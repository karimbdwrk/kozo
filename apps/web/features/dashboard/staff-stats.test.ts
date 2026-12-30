import { describe, expect, it } from "vitest";

import {
  attentionItems,
  hoursBetween,
  hoursDone,
  learnersInTraining,
  presenceRate,
  trend,
  weeklyHours,
  type StatEnrolment,
  type StatSession,
} from "./staff-stats";

const TZ = "Europe/Paris";

function session(
  over: Partial<StatSession> & Pick<StatSession, "id" | "startsAt" | "endsAt">,
): StatSession {
  return {
    cohortId: "c1",
    status: "planned",
    modality: "on_site",
    roomId: "r1",
    trainerId: "t1",
    ...over,
  };
}

const enrolments: StatEnrolment[] = [
  { cohortId: "c1", membershipId: "m1", createdAt: "2027-01-01T09:00:00.000Z" },
  { cohortId: "c1", membershipId: "m2", createdAt: "2027-01-01T09:00:00.000Z" },
  // Joined later: not expected at the early cours.
  { cohortId: "c1", membershipId: "m3", createdAt: "2027-01-20T09:00:00.000Z" },
  { cohortId: "c2", membershipId: "m1", createdAt: "2027-01-01T09:00:00.000Z" },
];

describe("trend", () => {
  it("is a relative change, or null without a previous value", () => {
    expect(trend(12, 10)).toBeCloseTo(20);
    expect(trend(5, 10)).toBeCloseTo(-50);
    expect(trend(3, 0)).toBeNull();
  });
});

describe("learnersInTraining", () => {
  const cohorts = [
    { id: "c1", startsOn: "2027-01-04", endsOn: "2027-03-31" },
    { id: "c2", startsOn: "2027-01-04", endsOn: "2027-03-31" },
    { id: "c3", startsOn: "2027-06-01", endsOn: null },
  ];

  it("counts each learner once, only in running groups, once enrolled", () => {
    expect(learnersInTraining(cohorts, enrolments, "2027-01-10", TZ)).toBe(2);
    expect(learnersInTraining(cohorts, enrolments, "2027-02-01", TZ)).toBe(3);
    expect(learnersInTraining(cohorts, enrolments, "2026-12-15", TZ)).toBe(0);
  });
});

describe("weeklyHours", () => {
  it("adds the hours of held cours to the local week of their start", () => {
    const sessions = [
      // Monday 11 Jan 2027, 9:00–12:30 in Paris.
      session({
        id: "a",
        startsAt: "2027-01-11T08:00:00.000Z",
        endsAt: "2027-01-11T11:30:00.000Z",
      }),
      // Sunday 17 Jan 23:30 Paris = 22:30 UTC: still the week of the 11th.
      session({
        id: "b",
        startsAt: "2027-01-17T22:30:00.000Z",
        endsAt: "2027-01-17T23:00:00.000Z",
      }),
      // Cancelled: ignored.
      session({
        id: "c",
        startsAt: "2027-01-12T08:00:00.000Z",
        endsAt: "2027-01-12T11:00:00.000Z",
        status: "cancelled",
      }),
      // Monday 18 Jan 0:30 Paris = Sunday 23:30 UTC: next week.
      session({
        id: "d",
        startsAt: "2027-01-17T23:30:00.000Z",
        endsAt: "2027-01-18T01:30:00.000Z",
      }),
    ];
    expect(weeklyHours(sessions, "2027-01-11", 2, TZ)).toEqual([
      { weekStart: "2027-01-11", hours: 4, count: 2 },
      { weekStart: "2027-01-18", hours: 2, count: 1 },
    ]);
  });

  it("counts real hours across the clock change", () => {
    // Saturday 27 Mar 2027 23:00 Paris (UTC+1) to Sunday 28 Mar 4:00 Paris (UTC+2): 4 real hours.
    const s = session({
      id: "x",
      startsAt: "2027-03-27T22:00:00.000Z",
      endsAt: "2027-03-28T02:00:00.000Z",
    });
    expect(weeklyHours([s], "2027-03-22", 1, TZ)[0]?.hours).toBe(4);
  });
});

describe("presenceRate and attention", () => {
  const early = session({
    id: "s1",
    startsAt: "2027-01-11T08:00:00.000Z",
    endsAt: "2027-01-11T11:30:00.000Z",
  });
  const late = session({
    id: "s2",
    startsAt: "2027-01-25T08:00:00.000Z",
    endsAt: "2027-01-25T11:30:00.000Z",
  });
  const present = new Map([
    ["s1", 2],
    ["s2", 2],
  ]);

  it("compares attendance with the learners enrolled at each cours", () => {
    const r = presenceRate(
      [early, late],
      enrolments,
      present,
      "2027-01-01T00:00:00.000Z",
      "2027-02-01T00:00:00.000Z",
    );
    expect(r).toEqual({ present: 4, expected: 5, rate: 80 });
  });

  it("has no rate without any finished cours", () => {
    expect(
      presenceRate([], enrolments, present, "2027-01-01T00:00:00.000Z", "2027-02-01T00:00:00.000Z")
        .rate,
    ).toBeNull();
  });

  it("lists upcoming gaps first, then incomplete attendance", () => {
    const noTrainer = session({
      id: "u1",
      startsAt: "2027-02-03T08:00:00.000Z",
      endsAt: "2027-02-03T11:00:00.000Z",
      trainerId: null,
    });
    const noRoom = session({
      id: "u2",
      startsAt: "2027-02-02T08:00:00.000Z",
      endsAt: "2027-02-02T11:00:00.000Z",
      roomId: null,
    });
    const remote = session({
      id: "u3",
      startsAt: "2027-02-02T13:00:00.000Z",
      endsAt: "2027-02-02T15:00:00.000Z",
      roomId: null,
      modality: "remote",
    });
    const items = attentionItems([early, late, noTrainer, noRoom, remote], enrolments, present, {
      nowIso: "2027-02-01T12:00:00.000Z",
      upcomingUntilIso: "2027-02-15T00:00:00.000Z",
      pastFromIso: "2027-01-18T00:00:00.000Z",
    });
    expect(items.map((i) => `${i.kind}:${i.sessionId}`)).toEqual([
      "noRoom:u2",
      "noTrainer:u1",
      "incomplete:s2",
    ]);
  });

  it("does not flag attendance when the user cannot see it", () => {
    const items = attentionItems([late], enrolments, null, {
      nowIso: "2027-02-01T12:00:00.000Z",
      upcomingUntilIso: "2027-02-15T00:00:00.000Z",
      pastFromIso: "2027-01-18T00:00:00.000Z",
    });
    expect(items).toEqual([]);
  });

  it("sums hours by period and done per group", () => {
    expect(
      hoursBetween([early, late], "2027-01-01T00:00:00.000Z", "2027-01-20T00:00:00.000Z"),
    ).toBe(3.5);
    expect(hoursDone([early, late], "c1", "2027-01-20T00:00:00.000Z")).toBe(3.5);
    expect(hoursDone([early, late], "c1", "2027-02-01T00:00:00.000Z")).toBe(7);
  });
});
