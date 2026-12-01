"use server";

import { changePasswordSchema, ownNameSchema } from "@kozo/shared";
import { redirect } from "next/navigation";

import { fromAuthError, fromZodError, type ActionState } from "@/features/auth/action-state";
import { requireAal2 } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

// "Mon profil": a person only ever changes their own data (RLS: a user only
// updates their own profile; Supabase Auth: the session's own password).

export async function updateMyName(_prev: ActionState, input: unknown): Promise<ActionState> {
  const user = await requireAal2();
  const parsed = ownNameSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ first_name: parsed.data.firstName, last_name: parsed.data.lastName })
    .eq("id", user.id);
  if (error) {
    console.error("own profile update failed", { code: error.code });
    return { error: "common.genericError" };
  }
  redirect("/account?notice=nameSaved");
}

export async function changeMyPassword(_prev: ActionState, input: unknown): Promise<ActionState> {
  await requireAal2();
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fromAuthError(error);
  redirect("/account?notice=passwordChanged");
}
