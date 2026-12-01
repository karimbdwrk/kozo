import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

// The signed-in person's own name, read and written by the server.
// Used on /set-password, which comes BEFORE TOTP setup: RLS requires aal2 on
// profiles, so the user's own client cannot reach it yet. Callers pass the id
// of the verified session user (requireUser), never an id from the client.
// Only the two name columns are touched.

export type OwnName = { firstName: string; lastName: string };

function adminOrNull() {
  try {
    return createAdminClient();
  } catch {
    console.error("own name unavailable: SUPABASE_SECRET_KEY is not configured");
    return null;
  }
}

export async function readOwnName(userId: string): Promise<OwnName> {
  const admin = adminOrNull();
  if (!admin) return { firstName: "", lastName: "" };
  const { data } = await admin
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", userId)
    .maybeSingle();
  return { firstName: data?.first_name ?? "", lastName: data?.last_name ?? "" };
}

export async function writeOwnName(userId: string, name: OwnName): Promise<void> {
  const admin = adminOrNull();
  if (!admin) return;
  const { error } = await admin
    .from("profiles")
    .update({ first_name: name.firstName, last_name: name.lastName })
    .eq("id", userId);
  if (error) console.error("own name update failed", { code: error.code });
}
