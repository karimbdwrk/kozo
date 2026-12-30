// Figures of the centre dashboard, computed from plain rows so they can be
// tested without a database. Dates are local calendar dates (YYYY-MM-DD) in
// the centre's time zone; instants are UTC ISO strings.

import { addDays, mondayOf, utcToLocal, type LocalDate } from "@kozo/shared";

import { cohortStatus } from "../planning/cohort-dates";

export type StatSession = {
  id: string;
  cohortId: string;
  startsAt: string;
  endsAt: string;
  status: "planned" | "cancelled";
  modality: "on_site" | "remote";
  roomId: string | null;
  trainerId: string | null;
};

export type StatCohort = {
  id: string;
  startsOn: string | null;
  endsOn: string | null;
};

export type StatEnrolment = { cohortId: string; membershipId: string; createdAt: string };

export function sessionHours(session: Pick<StatSession, "startsAt" | "endsAt">): number {
  return (Date.parse(session.endsAt) - Date.parse(session.startsAt)) / 3_600_000;
}

function sumHours(sessions: StatSession[]): number {
  return sessions.reduce((sum, s) => sum + sessionHours(s), 0);
}

// Cours that take place (cancelled ones count for nothing).
function held(sessions: StatSession[]): StatSession[] {
  return sessions.filter((s) => s.status === "planned");
}

// Relative change, in %: null when there is nothing to compare with.
export function trend(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export function ongoingCohorts<T extends StatCohort>(cohorts: T[], date: LocalDate): T[] {
  return cohorts.filter((c) => cohortStatus(c.startsOn, c.endsOn, date) === "ongoing");
}

// Distinct learners enrolled (on that day) in a group running on that day.
export function learnersInTraining(
  cohorts: StatCohort[],
  enrolments: StatEnrolment[],
  date: LocalDate,
  timeZone: string,
): number {
  const running = new Set(ongoingCohorts(cohorts, date).map((c) => c.id));
  const learners = new Set<string>();
  for (const e of enrolments) {
    if (running.has(e.cohortId) && utcToLocal(e.createdAt, timeZone).date <= date) {
      learners.add(e.membershipId);
    }
  }
  return learners.size;
}

export type WeekHours = { weekStart: LocalDate; hours: number; count: number };

// Hours of cours held per local week (Monday to Sunday), for `weeks` weeks
// starting on `firstMonday`. A cours counts in the week of its start.
export function weeklyHours(
  sessions: StatSession[],
  firstMonday: LocalDate,
  weeks: number,
  timeZone: string,
): WeekHours[] {
  const result = Array.from({ length: weeks }, (_, i) => ({
    weekStart: addDays(firstMonday, i * 7),
    hours: 0,
    count: 0,
  }));
  const byWeek = new Map(result.map((w) => [w.weekStart, w]));
  for (const s of held(sessions)) {
    const week = byWeek.get(mondayOf(utcToLocal(s.startsAt, timeZone).date));
    if (!week) continue;
    week.hours += sessionHours(s);
    week.count += 1;
  }
  return result;
}

export function hoursBetween(sessions: StatSession[], fromIso: string, toIso: string): number {
  return sumHours(held(sessions).filter((s) => s.startsAt >= fromIso && s.startsAt < toIso));
}

// Learners expected at a cours: those enrolled in its group when it started.
// TODO: approximation — enrolments removed since are not known (no history),
// so a learner who left the group is no longer counted as expected.
export function expectedAt(session: StatSession, enrolments: StatEnrolment[]): number {
  return enrolments.filter(
    (e) => e.cohortId === session.cohortId && e.createdAt <= session.startsAt,
  ).length;
}

export type Presence = { present: number; expected: number };

export function presenceOf(
  session: StatSession,
  enrolments: StatEnrolment[],
  presentBySession: ReadonlyMap<string, number>,
): Presence {
  const present = presentBySession.get(session.id) ?? 0;
  // Someone who signed then left the group is still counted once.
  return { present, expected: Math.max(expectedAt(session, enrolments), present) };
}

// Attendance over the cours held and finished in [fromIso, toIso).
export function presenceRate(
  sessions: StatSession[],
  enrolments: StatEnrolment[],
  presentBySession: ReadonlyMap<string, number>,
  fromIso: string,
  toIso: string,
): { present: number; expected: number; rate: number | null } {
  let present = 0;
  let expected = 0;
  for (const s of held(sessions)) {
    if (s.endsAt < fromIso || s.endsAt >= toIso) continue;
    const p = presenceOf(s, enrolments, presentBySession);
    present += p.present;
    expected += p.expected;
  }
  return { present, expected, rate: expected === 0 ? null : (present / expected) * 100 };
}

export type Attention =
  | { kind: "noTrainer" | "noRoom"; sessionId: string; startsAt: string }
  | { kind: "incomplete"; sessionId: string; startsAt: string; present: number; expected: number };

// Things to fix: upcoming cours missing a trainer or a room, and finished
// cours where some expected learners have no attendance (only when the user
// can see attendance).
export function attentionItems(
  sessions: StatSession[],
  enrolments: StatEnrolment[],
  presentBySession: ReadonlyMap<string, number> | null,
  {
    nowIso,
    upcomingUntilIso,
    pastFromIso,
  }: { nowIso: string; upcomingUntilIso: string; pastFromIso: string },
): Attention[] {
  const items: Attention[] = [];
  for (const s of held(sessions)) {
    if (s.startsAt >= nowIso && s.startsAt < upcomingUntilIso) {
      if (s.trainerId === null)
        items.push({ kind: "noTrainer", sessionId: s.id, startsAt: s.startsAt });
      if (s.modality === "on_site" && s.roomId === null)
        items.push({ kind: "noRoom", sessionId: s.id, startsAt: s.startsAt });
    } else if (presentBySession && s.endsAt <= nowIso && s.endsAt >= pastFromIso) {
      const p = presenceOf(s, enrolments, presentBySession);
      if (p.present < p.expected)
        items.push({ kind: "incomplete", sessionId: s.id, startsAt: s.startsAt, ...p });
    }
  }
  // Upcoming first (soonest first), then the most recent past ones.
  const upcoming = items
    .filter((i) => i.kind !== "incomplete")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = items
    .filter((i) => i.kind === "incomplete")
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return [...upcoming, ...past];
}

// Hours already held by a group (cours finished before now).
export function hoursDone(sessions: StatSession[], cohortId: string, nowIso: string): number {
  return sumHours(held(sessions).filter((s) => s.cohortId === cohortId && s.endsAt <= nowIso));
}
