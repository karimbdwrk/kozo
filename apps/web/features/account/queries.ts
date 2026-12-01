import "server-only";

import type { Enums } from "@kozo/shared";

import { createClient } from "@/lib/supabase/server";

export type MyProfile = { firstName: string; lastName: string; email: string };

export type MyCentre = {
  membershipId: string;
  status: Enums<"membership_status">;
  centre: { name: string; slug: string } | null;
  role: { name: string; system_key: string | null };
};

// Read AS THE USER (aal2): their own profile and memberships only (RLS).
export async function getMyProfile(userId: string): Promise<MyProfile | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("first_name, last_name, email")
    .eq("id", userId)
    .maybeSingle();
  if (!data) return null;
  return { firstName: data.first_name, lastName: data.last_name, email: data.email ?? "" };
}

export async function listMyCentres(userId: string): Promise<MyCentre[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("id, status, organizations(name, slug), roles(name, system_key)")
    .eq("user_id", userId)
    .order("created_at")
    .limit(100);

  return (data ?? []).flatMap((m) =>
    m.roles
      ? [
          {
            membershipId: m.id,
            status: m.status,
            // Only active memberships give access to the centre itself (RLS).
            centre: m.organizations
              ? { name: m.organizations.name, slug: m.organizations.slug }
              : null,
            role: { name: m.roles.name, system_key: m.roles.system_key },
          },
        ]
      : [],
  );
}

export async function hasVerifiedTotp(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  return (data?.totp ?? []).some((f) => f.status === "verified");
}
