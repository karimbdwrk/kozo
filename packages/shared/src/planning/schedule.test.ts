import { describe, expect, it } from "vitest";

import { groupByLocalDay, mondayOf, mySessionSchema, weekBounds, type MySession } from "./schedule";

const PARIS = "Europe/Paris";

const row = (id: string, startsAt: string): MySession =>
  mySessionSchema.parse({
    id,
    organization_id: "org",
    organization_name: "Centre",
    starts_at: startsAt,
    ends_at: startsAt,
    status: "planned",
    modality: "on_site",
    cohort_name: "Groupe",
    module_name: null,
    room_name: null,
    campus_name: null,
    campus_address: null,
    visio_url: null,
    trainer_name: null,
    my_role: "learner",
  });

describe("mondayOf", () => {
  it("finds the Monday of the week, Sunday included", () => {
    expect(mondayOf("2027-03-03")).toBe("2027-03-01"); // Wednesday
    expect(mondayOf("2027-03-01")).toBe("2027-03-01"); // Monday
    expect(mondayOf("2027-03-07")).toBe("2027-03-01"); // Sunday
    expect(mondayOf("2027-01-01")).toBe("2026-12-28"); // across years
  });
});

describe("weekBounds", () => {
  it("covers a local week, 7 x 24h minus the DST hour in March", () => {
    expect(weekBounds("2027-03-22", PARIS)).toEqual({
      fromIso: "2027-03-21T23:00:00.000Z",
      toIso: "2027-03-28T22:00:00.000Z",
    });
  });
});

describe("groupByLocalDay", () => {
  it("groups by Paris day, sorted, even when the UTC date differs", () => {
    const days = groupByLocalDay(
      [
        row("b", "2027-03-02T13:00:00Z"),
        row("a", "2027-03-02T08:00:00Z"),
        // 00:30 in Paris on 4 March, still 3 March in UTC.
        row("c", "2027-03-03T23:30:00Z"),
      ],
      PARIS,
    );
    expect(days.map((d) => [d.date, d.sessions.map((s) => s.id)])).toEqual([
      ["2027-03-02", ["a", "b"]],
      ["2027-03-04", ["c"]],
    ]);
  });

  it("rejects an unexpected role from the database", () => {
    expect(
      mySessionSchema.safeParse({ ...row("x", "2027-03-02T08:00:00Z"), my_role: "admin" }).success,
    ).toBe(false);
  });
});
