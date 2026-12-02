import { z } from "zod";

// Error messages are message keys, translated by each app.
export const PLANNING_ERROR = {
  nameInvalid: "planning.errors.nameInvalid",
  codeInvalid: "planning.errors.codeInvalid",
  descriptionInvalid: "planning.errors.descriptionInvalid",
  hoursInvalid: "planning.errors.hoursInvalid",
  trainingRequired: "planning.errors.trainingRequired",
  dateInvalid: "planning.errors.dateInvalid",
  endsBeforeStart: "planning.errors.endsBeforeStart",
  campusInvalid: "planning.errors.campusInvalid",
  learnerRequired: "planning.errors.learnerRequired",
} as const;

// Same limits as the database checks.
const nameField = z
  .string()
  .trim()
  .min(1, PLANNING_ERROR.nameInvalid)
  .max(200, PLANNING_ERROR.nameInvalid);

// Optional text: an empty input is stored as null.
function optionalText(max: number, message: string) {
  return z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));
}

export const trainingSchema = z.object({
  name: nameField,
  code: optionalText(50, PLANNING_ERROR.codeInvalid),
  description: optionalText(4000, PLANNING_ERROR.descriptionInvalid),
});

export type TrainingFormValues = z.input<typeof trainingSchema>;
export type TrainingInput = z.output<typeof trainingSchema>;
export const emptyTrainingForm: TrainingFormValues = { name: "", code: "", description: "" };

export const MODULE_HOURS = { max: 9999 } as const;

// Planned hours: empty, or a positive number with at most 2 decimals
// (comma or dot, as typed in France).
export const trainingModuleSchema = z.object({
  name: nameField,
  plannedHours: z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine(
      (v) =>
        v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= MODULE_HOURS.max),
      { message: PLANNING_ERROR.hoursInvalid },
    )
    .transform((v) => (v === "" ? null : Number(v))),
});

export type TrainingModuleFormValues = z.input<typeof trainingModuleSchema>;
export type TrainingModuleInput = z.output<typeof trainingModuleSchema>;
export const emptyTrainingModuleForm: TrainingModuleFormValues = { name: "", plannedHours: "" };

// A calendar date as typed in <input type="date"> (YYYY-MM-DD), or empty.
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || isIsoDate(v), { message: PLANNING_ERROR.dateInvalid })
  .transform((v) => (v === "" ? null : v));

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const optionalUuid = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || z.uuid().safeParse(v).success, { message })
    .transform((v) => (v === "" ? null : v));

// The training of a cohort is chosen at creation and never changes (its
// cours use the training's modules), so the edit form omits it.
export const cohortDetailsSchema = z
  .object({
    name: nameField,
    startsOn: optionalDate,
    endsOn: optionalDate,
    defaultCampusId: optionalUuid(PLANNING_ERROR.campusInvalid),
  })
  .refine((v) => v.startsOn === null || v.endsOn === null || v.endsOn >= v.startsOn, {
    message: PLANNING_ERROR.endsBeforeStart,
    path: ["endsOn"],
  });

export const cohortSchema = z
  .object({
    trainingId: z.uuid(PLANNING_ERROR.trainingRequired),
    name: nameField,
    startsOn: optionalDate,
    endsOn: optionalDate,
    defaultCampusId: optionalUuid(PLANNING_ERROR.campusInvalid),
  })
  .refine((v) => v.startsOn === null || v.endsOn === null || v.endsOn >= v.startsOn, {
    message: PLANNING_ERROR.endsBeforeStart,
    path: ["endsOn"],
  });

export type CohortFormValues = z.input<typeof cohortSchema>;
export type CohortInput = z.output<typeof cohortSchema>;
export type CohortDetailsFormValues = z.input<typeof cohortDetailsSchema>;
export type CohortDetailsInput = z.output<typeof cohortDetailsSchema>;
export const emptyCohortForm: CohortFormValues = {
  trainingId: "",
  name: "",
  startsOn: "",
  endsOn: "",
  defaultCampusId: "",
};

export const enrolLearnerSchema = z.object({
  membershipId: z.uuid(PLANNING_ERROR.learnerRequired),
});
