import { mySessionSchema, weekBounds, type LocalDate, type MySession } from "@kozo/shared";
import { z } from "zod";

import { supabase } from "@/lib/supabase";

// Centres are in France for now: the schedule is shown in Paris time,
// whatever the phone's time zone (a trainee abroad still sees 9:00).
// TODO: use organization_settings.timezone when centres outside France come.
export const SCHEDULE_TIME_ZONE = "Europe/Paris";

// Data access layer (kept apart from screens so offline support can be added
// later). The database function returns only the user's own cours.
export async function listMyWeek(monday: LocalDate): Promise<MySession[]> {
  const { fromIso, toIso } = weekBounds(monday, SCHEDULE_TIME_ZONE);
  const { data, error } = await supabase.rpc("my_sessions", { p_from: fromIso, p_to: toIso });
  if (error) throw error;
  return z.array(mySessionSchema).parse(data);
}
