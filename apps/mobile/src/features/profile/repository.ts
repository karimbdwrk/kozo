import { z } from "zod";

import { supabase } from "@/lib/supabase";

// "Mon profil": the user's name, e-mail and roles in each centre (RLS returns
// only their own profile and memberships).

export type MyProfile = {
  firstName: string;
  lastName: string;
  email: string | null;
  centres: { organizationName: string; roles: { systemKey: string | null; name: string }[] }[];
};

const membershipSchema = z.object({
  organization_id: z.string(),
  organizations: z.object({ name: z.string() }).nullable(),
  roles: z.object({ name: z.string(), system_key: z.string().nullable() }).nullable(),
});

export async function getMyProfile(): Promise<MyProfile> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) throw userError ?? new Error("no user");

  const [profile, memberships] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("memberships")
      .select("organization_id, organizations(name), roles(name, system_key)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(50),
  ]);
  if (profile.error) throw profile.error;
  if (memberships.error) throw memberships.error;

  const rows = z.array(membershipSchema).parse(memberships.data);
  const byCentre = new Map<string, MyProfile["centres"][number]>();
  for (const row of rows) {
    const centre = byCentre.get(row.organization_id) ?? {
      organizationName: row.organizations?.name ?? "",
      roles: [],
    };
    if (row.roles) centre.roles.push({ systemKey: row.roles.system_key, name: row.roles.name });
    byCentre.set(row.organization_id, centre);
  }

  return {
    firstName: profile.data?.first_name ?? "",
    lastName: profile.data?.last_name ?? "",
    email: user.email ?? null,
    centres: [...byCentre.values()].sort((a, b) =>
      a.organizationName.localeCompare(b.organizationName, "fr"),
    ),
  };
}
