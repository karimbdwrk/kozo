import { z } from "zod";

import { isIsoDate } from "./schemas";
import { addDays, localToUtcIso, weeklyDates, type LocalDate, type LocalTime } from "./time";

export const SESSION_ERROR = {
  cohortRequired: "planning.sessions.errors.cohortRequired",
  optionInvalid: "planning.sessions.errors.optionInvalid",
  dateInvalid: "planning.errors.dateInvalid",
  timeInvalid: "planning.sessions.errors.timeInvalid",
  endBeforeStart: "planning.sessions.errors.endBeforeStart",
  visioInvalid: "planning.sessions.errors.visioInvalid",
  untilInvalid: "planning.sessions.errors.untilInvalid",
  untilTooFar: "planning.sessions.errors.untilTooFar",
  notesInvalid: "planning.sessions.errors.notesInvalid",
} as const;

// A weekly repetition covers one year at most (about 52 weeks, x2 for full days).
export const MAX_REPEAT_DAYS = 366;
export const MAX_OCCURRENCES = 60;

const optionalUuid = z
  .string()
  .trim()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, {
    message: SESSION_ERROR.optionInvalid,
  })
  .transform((v) => (v === "" ? null : v));

const localDate = z.string().trim().refine(isIsoDate, { message: SESSION_ERROR.dateInvalid });
const localTime = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, SESSION_ERROR.timeInvalid);

// What a cours is about and where: shared by creation and edition.
const sessionDetails = {
  cohortId: z.uuid(SESSION_ERROR.cohortRequired),
  moduleId: optionalUuid,
  trainerMembershipId: optionalUuid,
  modality: z.enum(["on_site", "remote"]),
  roomId: optionalUuid,
  visioUrl: z
    .string()
    .trim()
    .max(2000, SESSION_ERROR.visioInvalid)
    .refine((v) => v === "" || /^https:\/\/[^\s]+$/.test(v), {
      message: SESSION_ERROR.visioInvalid,
    })
    .transform((v) => (v === "" ? null : v)),
  notes: z
    .string()
    .trim()
    .max(4000, SESSION_ERROR.notesInvalid)
    .transform((v) => (v === "" ? null : v)),
};

// Remote cours have no room; on-site cours have no visio link (same as the DB).
function normaliseModality<
  T extends { modality: "on_site" | "remote"; roomId: string | null; visioUrl: string | null },
>(v: T): T {
  return v.modality === "remote" ? { ...v, roomId: null } : { ...v, visioUrl: null };
}

export const SESSION_SLOTS = ["morning", "afternoon", "full_day", "custom"] as const;
export type SessionSlot = (typeof SESSION_SLOTS)[number];

export const createSessionSchema = z
  .object({
    ...sessionDetails,
    date: localDate,
    slot: z.enum(SESSION_SLOTS),
    startTime: z.string().trim(),
    endTime: z.string().trim(),
    repeat: z.enum(["none", "weekly"]),
    repeatUntil: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    if (v.slot === "custom") {
      const start = localTime.safeParse(v.startTime);
      const end = localTime.safeParse(v.endTime);
      if (!start.success)
        ctx.addIssue({ code: "custom", message: SESSION_ERROR.timeInvalid, path: ["startTime"] });
      if (!end.success)
        ctx.addIssue({ code: "custom", message: SESSION_ERROR.timeInvalid, path: ["endTime"] });
      if (start.success && end.success && v.endTime <= v.startTime) {
        ctx.addIssue({ code: "custom", message: SESSION_ERROR.endBeforeStart, path: ["endTime"] });
      }
    }
    if (v.repeat === "weekly") {
      if (!isIsoDate(v.repeatUntil) || v.repeatUntil < v.date) {
        ctx.addIssue({
          code: "custom",
          message: SESSION_ERROR.untilInvalid,
          path: ["repeatUntil"],
        });
      } else if (isIsoDate(v.date) && v.repeatUntil > addDays(v.date, MAX_REPEAT_DAYS)) {
        ctx.addIssue({ code: "custom", message: SESSION_ERROR.untilTooFar, path: ["repeatUntil"] });
      }
    }
  })
  .transform(normaliseModality);

export type CreateSessionFormValues = z.input<typeof createSessionSchema>;
export type CreateSessionInput = z.output<typeof createSessionSchema>;

export const emptyCreateSessionForm: CreateSessionFormValues = {
  cohortId: "",
  moduleId: "",
  trainerMembershipId: "",
  modality: "on_site",
  roomId: "",
  visioUrl: "",
  notes: "",
  date: "",
  slot: "morning",
  startTime: "",
  endTime: "",
  repeat: "none",
  repeatUntil: "",
};

// Editing one cours: explicit times, no repetition, no full-day split.
export const updateSessionSchema = z
  .object({
    ...sessionDetails,
    date: localDate,
    startTime: localTime,
    endTime: localTime,
  })
  .refine((v) => v.endTime > v.startTime, {
    message: SESSION_ERROR.endBeforeStart,
    path: ["endTime"],
  })
  .transform(normaliseModality);

export type UpdateSessionFormValues = z.input<typeof updateSessionSchema>;
export type UpdateSessionInput = z.output<typeof updateSessionSchema>;

export type HalfDays = {
  morningStart: LocalTime;
  morningEnd: LocalTime;
  afternoonStart: LocalTime;
  afternoonEnd: LocalTime;
};

export type SessionInterval = { startsAt: string; endsAt: string; date: LocalDate };

// Expand a creation request into UTC intervals: one per day, or two for a
// full day (morning + afternoon, so attendance is taken per half-day), on
// each date of the repetition. Times are local to the centre's time zone.
export function buildSessionIntervals(
  input: Pick<
    CreateSessionInput,
    "date" | "slot" | "startTime" | "endTime" | "repeat" | "repeatUntil"
  >,
  halfDays: HalfDays,
  timeZone: string,
): SessionInterval[] {
  const dates =
    input.repeat === "weekly"
      ? weeklyDates(input.date, input.repeatUntil, MAX_OCCURRENCES)
      : [input.date];

  const ranges: [LocalTime, LocalTime][] =
    input.slot === "morning"
      ? [[halfDays.morningStart, halfDays.morningEnd]]
      : input.slot === "afternoon"
        ? [[halfDays.afternoonStart, halfDays.afternoonEnd]]
        : input.slot === "full_day"
          ? [
              [halfDays.morningStart, halfDays.morningEnd],
              [halfDays.afternoonStart, halfDays.afternoonEnd],
            ]
          : [[input.startTime, input.endTime]];

  return dates.flatMap((date) =>
    ranges.map(([start, end]) => ({
      date,
      startsAt: localToUtcIso(date, start, timeZone),
      endsAt: localToUtcIso(date, end, timeZone),
    })),
  );
}

// Half-day hours of a centre (settings page).
export const halfDaysSchema = z
  .object({
    morningStart: localTime,
    morningEnd: localTime,
    afternoonStart: localTime,
    afternoonEnd: localTime,
  })
  .refine(
    (v) =>
      v.morningStart < v.morningEnd &&
      v.morningEnd <= v.afternoonStart &&
      v.afternoonStart < v.afternoonEnd,
    { message: "planning.settings.errors.order", path: ["afternoonEnd"] },
  );

export type HalfDaysFormValues = z.input<typeof halfDaysSchema>;
