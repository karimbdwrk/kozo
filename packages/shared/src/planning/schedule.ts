import { z } from "zod";

import { addDays, localToUtcIso, utcToLocal, type LocalDate } from "./time";

// Rows of public.my_sessions ("Mon emploi du temps"), validated at the
// boundary: generated types say non-null, but joins can return null.
export const mySessionSchema = z.object({
  id: z.string(),
  organization_id: z.string(),
  organization_name: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.enum(["planned", "cancelled"]),
  modality: z.enum(["on_site", "remote"]),
  cohort_name: z.string(),
  module_name: z.string().nullable(),
  room_name: z.string().nullable(),
  campus_name: z.string().nullable(),
  campus_address: z.string().nullable(),
  visio_url: z.string().nullable(),
  trainer_name: z.string().nullable(),
  my_role: z.enum(["learner", "trainer"]),
});

export type MySession = z.infer<typeof mySessionSchema>;

// Monday of the week containing `date` (weeks start on Monday in France).
export function mondayOf(date: LocalDate): LocalDate {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 = Sunday
  return addDays(date, weekday === 0 ? -6 : 1 - weekday);
}

// UTC bounds of the local week starting on `monday`.
export function weekBounds(
  monday: LocalDate,
  timeZone: string,
): { fromIso: string; toIso: string } {
  return {
    fromIso: localToUtcIso(monday, "00:00", timeZone),
    toIso: localToUtcIso(addDays(monday, 7), "00:00", timeZone),
  };
}

export type ScheduleDay = { date: LocalDate; sessions: MySession[] };

// Cours grouped by local day, in time order; days without cours are left out.
export function groupByLocalDay(sessions: MySession[], timeZone: string): ScheduleDay[] {
  const days = new Map<LocalDate, MySession[]>();
  for (const session of [...sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const { date } = utcToLocal(session.starts_at, timeZone);
    days.set(date, [...(days.get(date) ?? []), session]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, sessions: list }));
}
