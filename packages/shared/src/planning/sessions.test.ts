import { describe, expect, it } from "vitest";

import {
  buildSessionIntervals,
  createSessionSchema,
  emptyCreateSessionForm,
  halfDaysSchema,
  MAX_OCCURRENCES,
  updateSessionSchema,
} from "./sessions";

const COHORT = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
const ROOM = "7a1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
const HALF_DAYS = {
  morningStart: "09:00",
  morningEnd: "12:30",
  afternoonStart: "13:30",
  afternoonEnd: "17:00",
};
const base = { ...emptyCreateSessionForm, cohortId: COHORT, date: "2027-03-02" };

describe("createSessionSchema", () => {
  it("requires a cohort and a valid date", () => {
    expect(createSessionSchema.safeParse({ ...base, cohortId: "" }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...base, date: "2027-02-30" }).success).toBe(false);
  });

  it("checks custom times only for a custom slot", () => {
    expect(createSessionSchema.safeParse({ ...base, slot: "morning" }).success).toBe(true);
    const bad = createSessionSchema.safeParse({
      ...base,
      slot: "custom",
      startTime: "14:00",
      endTime: "10:00",
    });
    expect(bad.error?.issues[0]).toMatchObject({
      message: "planning.sessions.errors.endBeforeStart",
      path: ["endTime"],
    });
  });

  it("bounds the weekly repetition", () => {
    const before = createSessionSchema.safeParse({
      ...base,
      repeat: "weekly",
      repeatUntil: "2027-03-01",
    });
    expect(before.error?.issues[0]?.message).toBe("planning.sessions.errors.untilInvalid");
    const far = createSessionSchema.safeParse({
      ...base,
      repeat: "weekly",
      repeatUntil: "2028-06-01",
    });
    expect(far.error?.issues[0]?.message).toBe("planning.sessions.errors.untilTooFar");
  });

  it("drops the room of a remote cours and the link of an on-site one", () => {
    const remote = createSessionSchema.parse({
      ...base,
      modality: "remote",
      roomId: ROOM,
      visioUrl: "https://visio.example/abc",
    });
    expect(remote).toMatchObject({ roomId: null, visioUrl: "https://visio.example/abc" });
    const onSite = createSessionSchema.parse({
      ...base,
      roomId: ROOM,
      visioUrl: "https://x.example",
    });
    expect(onSite).toMatchObject({ roomId: ROOM, visioUrl: null });
  });

  it("only accepts https visio links", () => {
    const result = createSessionSchema.safeParse({
      ...base,
      modality: "remote",
      visioUrl: "http://x.example",
    });
    expect(result.error?.issues[0]?.message).toBe("planning.sessions.errors.visioInvalid");
  });
});

describe("buildSessionIntervals", () => {
  it("splits a full day into morning and afternoon", () => {
    const input = createSessionSchema.parse({ ...base, slot: "full_day" });
    expect(buildSessionIntervals(input, HALF_DAYS, "Europe/Paris")).toEqual([
      {
        date: "2027-03-02",
        startsAt: "2027-03-02T08:00:00.000Z",
        endsAt: "2027-03-02T11:30:00.000Z",
      },
      {
        date: "2027-03-02",
        startsAt: "2027-03-02T12:30:00.000Z",
        endsAt: "2027-03-02T16:00:00.000Z",
      },
    ]);
  });

  it("repeats weekly at the same local time across the DST change", () => {
    const input = createSessionSchema.parse({
      ...base,
      date: "2027-03-23",
      slot: "custom",
      startTime: "10:00",
      endTime: "12:00",
      repeat: "weekly",
      repeatUntil: "2027-03-30",
    });
    expect(buildSessionIntervals(input, HALF_DAYS, "Europe/Paris").map((i) => i.startsAt)).toEqual([
      "2027-03-23T09:00:00.000Z",
      "2027-03-30T08:00:00.000Z",
    ]);
  });

  it("caps the number of occurrences", () => {
    const input = createSessionSchema.parse({
      ...base,
      repeat: "weekly",
      repeatUntil: "2028-03-01",
    });
    expect(buildSessionIntervals(input, HALF_DAYS, "Europe/Paris").length).toBeLessThanOrEqual(
      MAX_OCCURRENCES,
    );
  });
});

describe("updateSessionSchema and halfDaysSchema", () => {
  it("requires the end after the start", () => {
    const result = updateSessionSchema.safeParse({
      ...base,
      startTime: "10:00",
      endTime: "10:00",
    });
    expect(result.success).toBe(false);
  });

  it("keeps the half days in order", () => {
    expect(halfDaysSchema.safeParse(HALF_DAYS).success).toBe(true);
    expect(halfDaysSchema.safeParse({ ...HALF_DAYS, morningEnd: "14:00" }).success).toBe(false);
  });
});
