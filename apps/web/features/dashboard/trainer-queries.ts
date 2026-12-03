import "server-only";

import {
  mondayOf,
  mySessionSchema,
  utcToLocal,
  weekBounds,
  type LocalDate,
  type MySession,
} from "@kozo/shared";
import { z } from "zod";

import { requireUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

// The current user's memberships in a centre (a person can hold several).
export async function myMembershipIds(organizationId: string): Promise<string[]> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .eq("status", "active");
  return (data ?? []).map((m) => m.id);
}

export type TrainerWeek = { today: LocalDate; sessions: MySession[] };

// Cours the user teaches in this centre this week (public.my_sessions).
export async function myTeachingWeek(
  organizationId: string,
  timeZone: string,
): Promise<TrainerWeek | null> {
  const today = utcToLocal(new Date().toISOString(), timeZone).date;
  const { fromIso, toIso } = weekBounds(mondayOf(today), timeZone);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_sessions", { p_from: fromIso, p_to: toIso });
  if (error) return null;
  const parsed = z.array(mySessionSchema).safeParse(data);
  if (!parsed.success) return null;
  return {
    today,
    sessions: parsed.data.filter(
      (s) => s.organization_id === organizationId && s.my_role === "trainer",
    ),
  };
}
