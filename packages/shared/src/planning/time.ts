// Wall-clock helpers for planning. Cours are typed in the centre's local time
// (Europe/Paris by default) and stored as UTC instants (timestamptz). The
// conversion uses Intl, so daylight saving changes are handled: 9:00 stays
// 9:00 local before and after the last Sunday of March / October.

export type LocalDate = string; // YYYY-MM-DD
export type LocalTime = string; // HH:MM

function partsAt(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

// Offset of the time zone at a given instant, in milliseconds (Paris: +1h or +2h).
function offsetAt(utcMs: number, timeZone: string): number {
  const p = partsAt(utcMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

// Local date + time in `timeZone` -> UTC ISO string.
// A time that does not exist (inside the spring gap) moves forward by the gap.
export function localToUtcIso(date: LocalDate, time: LocalTime, timeZone: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let utc = wall - offsetAt(wall, timeZone);
  // The offset can differ at the corrected instant (near a DST change).
  const second = offsetAt(utc, timeZone);
  if (wall - second !== utc) utc = wall - second;
  return new Date(utc).toISOString();
}

// UTC instant -> local date and time in `timeZone`.
export function utcToLocal(iso: string, timeZone: string): { date: LocalDate; time: LocalTime } {
  const p = partsAt(Date.parse(iso), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    time: `${pad(p.hour)}:${pad(p.minute)}`,
  };
}

// Calendar arithmetic on local dates (no time zone involved).
export function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// The same weekday every week from `start` to `until` (inclusive).
export function weeklyDates(start: LocalDate, until: LocalDate, max: number): LocalDate[] {
  const dates: LocalDate[] = [];
  for (let d = start; d <= until && dates.length < max; d = addDays(d, 7)) dates.push(d);
  return dates;
}

// "09:00:00" (Postgres time) -> "09:00".
export function toLocalTime(pgTime: string): LocalTime {
  return pgTime.slice(0, 5);
}
