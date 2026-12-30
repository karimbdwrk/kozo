import { describe, expect, it } from "vitest";

import { cohortStatus, parisToday } from "./cohort-dates";

describe("parisToday", () => {
  it("uses the Paris calendar date, not the UTC one", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Paris (UTC+1 in winter).
    expect(parisToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    // 22:30 UTC in summer is 00:30 the next day in Paris (UTC+2).
    expect(parisToday(new Date("2027-07-14T22:30:00Z"))).toBe("2027-07-15");
    expect(parisToday(new Date("2027-07-14T21:30:00Z"))).toBe("2027-07-14");
  });
});

describe("cohortStatus", () => {
  const today = "2027-03-10";

  it("is unknown without any date", () => {
    expect(cohortStatus(null, null, today)).toBeNull();
  });

  it("is upcoming before the start day", () => {
    expect(cohortStatus("2027-03-11", "2027-04-30", today)).toBe("upcoming");
    expect(cohortStatus("2027-03-11", null, today)).toBe("upcoming");
  });

  it("is ongoing from the start day to the end day included", () => {
    expect(cohortStatus("2027-03-10", "2027-04-30", today)).toBe("ongoing");
    expect(cohortStatus("2027-01-04", "2027-03-10", today)).toBe("ongoing");
    expect(cohortStatus("2027-01-04", null, today)).toBe("ongoing");
    expect(cohortStatus(null, "2027-03-31", today)).toBe("ongoing");
  });

  it("is finished after the end day", () => {
    expect(cohortStatus("2027-01-04", "2027-03-09", today)).toBe("finished");
    expect(cohortStatus(null, "2027-03-09", today)).toBe("finished");
  });
});
