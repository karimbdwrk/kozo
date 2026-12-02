import { describe, expect, it } from "vitest";

import { addDays, localToUtcIso, toLocalTime, utcToLocal, weeklyDates } from "./time";

const PARIS = "Europe/Paris";

describe("localToUtcIso", () => {
  it("uses +1h in winter and +2h in summer", () => {
    expect(localToUtcIso("2027-01-12", "09:00", PARIS)).toBe("2027-01-12T08:00:00.000Z");
    expect(localToUtcIso("2027-07-12", "09:00", PARIS)).toBe("2027-07-12T07:00:00.000Z");
  });

  it("keeps 9:00 local on both sides of the DST changes", () => {
    // Spring forward: Sunday 28 March 2027; fall back: Sunday 31 October 2027.
    expect(localToUtcIso("2027-03-27", "09:00", PARIS)).toBe("2027-03-27T08:00:00.000Z");
    expect(localToUtcIso("2027-03-29", "09:00", PARIS)).toBe("2027-03-29T07:00:00.000Z");
    expect(localToUtcIso("2027-10-30", "09:00", PARIS)).toBe("2027-10-30T07:00:00.000Z");
    expect(localToUtcIso("2027-11-01", "09:00", PARIS)).toBe("2027-11-01T08:00:00.000Z");
  });

  it("round-trips with utcToLocal", () => {
    for (const [date, time] of [
      ["2027-03-28", "13:30"],
      ["2027-10-31", "17:00"],
      ["2027-12-31", "23:45"],
    ] as const) {
      expect(utcToLocal(localToUtcIso(date, time, PARIS), PARIS)).toEqual({ date, time });
    }
  });
});

describe("dates", () => {
  it("adds days across months and leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
  });

  it("lists the same weekday until the end date, with a cap", () => {
    expect(weeklyDates("2027-03-02", "2027-03-23", 100)).toEqual([
      "2027-03-02",
      "2027-03-09",
      "2027-03-16",
      "2027-03-23",
    ]);
    expect(weeklyDates("2027-03-02", "2027-03-22", 100)).toHaveLength(3);
    expect(weeklyDates("2027-03-02", "2028-03-02", 5)).toHaveLength(5);
  });

  it("trims Postgres times", () => {
    expect(toLocalTime("09:00:00")).toBe("09:00");
  });
});
