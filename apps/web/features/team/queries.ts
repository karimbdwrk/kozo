import "server-only";

import {
  sanitizeSearch,
  TEAM_PAGE_SIZE,
  type Enums,
  type TeamQuery,
  type Tables,
} from "@kozo/shared";

import { hasModule, type CentreContext } from "@/features/centres/queries";
import { createClient } from "@/lib/supabase/server";

export type TeamMember = Tables<"team_members">;

export type RoleOption = {
  id: string;
  name: string;
  system_key: string | null;
  kind: Enums<"role_kind">;
};

export type ScopeOption = { id: string; name: string };

const MEMBER_COLUMNS =
  "id, organization_id, user_id, status, created_at, role_id, role_name, role_system_key, role_kind, role_is_owner, company_id, funder_id, first_name, last_name, email";

// Read AS THE USER through the security_invoker view: RLS on memberships,
// roles and profiles applies. Paginated, sorted and filtered in the database.
export async function listTeamMembers(
  organizationId: string,
  query: TeamQuery,
): Promise<{ rows: TeamMember[]; total: number } | null> {
  const supabase = await createClient();
  const from = (query.page - 1) * TEAM_PAGE_SIZE;

  let request = supabase
    .from("team_members")
    .select(MEMBER_COLUMNS, { count: "exact" })
    .eq("organization_id", organizationId);

  if (query.status) request = request.eq("status", query.status);

  const search = query.q ? sanitizeSearch(query.q) : "";
  if (search) {
    const pattern = `%${search}%`;
    request = request.or(
      `first_name.ilike.${pattern},last_name.ilike.${pattern},email.ilike.${pattern}`,
    );
  }

  const { data, count, error } = await request
    .order(query.sort, { ascending: query.dir === "asc", nullsFirst: false })
    .order("id")
    .range(from, from + TEAM_PAGE_SIZE - 1);

  if (error) return null;
  return { rows: data, total: count ?? 0 };
}

export async function getTeamMember(
  organizationId: string,
  membershipId: string,
): Promise<TeamMember | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_members")
    .select(MEMBER_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", membershipId)
    .maybeSingle();
  return data;
}

// Roles the current user may hand out (same rule as the database).
export async function listAssignableRoles(organizationId: string): Promise<RoleOption[]> {
  const supabase = await createClient();
  const { data: ids } = await supabase.rpc("assignable_role_ids", { p_org: organizationId });
  if (!ids || ids.length === 0) return [];

  const { data } = await supabase
    .from("roles")
    .select("id, name, system_key, kind")
    .eq("organization_id", organizationId)
    .in("id", ids)
    .order("kind")
    .order("name");
  return data ?? [];
}

// Companies / funders a company or funder member can be attached to. Empty
// when the module is off or the user cannot read them (RLS).
export async function listScopes(
  centre: CentreContext,
): Promise<{ companies: ScopeOption[]; funders: ScopeOption[] }> {
  const supabase = await createClient();
  const orgId = centre.organization.id;

  const [companies, funders] = await Promise.all([
    hasModule(centre, "companies")
      ? supabase
          .from("companies")
          .select("id, name")
          .eq("organization_id", orgId)
          .order("name")
          .limit(500)
      : null,
    hasModule(centre, "funders")
      ? supabase
          .from("funders")
          .select("id, name")
          .eq("organization_id", orgId)
          .order("name")
          .limit(500)
      : null,
  ]);

  return { companies: companies?.data ?? [], funders: funders?.data ?? [] };
}
