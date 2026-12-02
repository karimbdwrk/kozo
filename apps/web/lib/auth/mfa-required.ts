import { needsMfaRequirement, type AuthenticatorLevel, type Database } from "@kozo/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

// public.mfa_required(), asked only when the session has no factor to verify.
// Any error or unexpected answer counts as "required" (fail closed).
export async function fetchMfaRequired(
  supabase: SupabaseClient<Database>,
  currentLevel: AuthenticatorLevel | null,
  nextLevel: AuthenticatorLevel | null,
): Promise<boolean> {
  if (!needsMfaRequirement(currentLevel, nextLevel)) return true;
  const { data, error } = await supabase.rpc("mfa_required");
  const parsed = z.boolean().safeParse(data);
  return error || !parsed.success ? true : parsed.data;
}
