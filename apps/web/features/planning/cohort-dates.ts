export type CohortStatus = "upcoming" | "ongoing" | "finished";

const parisDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Today's calendar date in Paris, as YYYY-MM-DD (comparable as a string with
// the cohorts' starts_on / ends_on).
export function parisToday(now: Date = new Date()): string {
  return parisDay.format(now);
}

// Where a group stands today. No dates at all: unknown (null).
export function cohortStatus(
  startsOn: string | null,
  endsOn: string | null,
  today: string,
): CohortStatus | null {
  if (!startsOn && !endsOn) return null;
  if (startsOn && startsOn > today) return "upcoming";
  if (endsOn && endsOn < today) return "finished";
  return "ongoing";
}
