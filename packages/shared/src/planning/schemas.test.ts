import { describe, expect, it } from "vitest";

import {
  cohortDetailsSchema,
  cohortSchema,
  emptyCohortForm,
  emptyTrainingForm,
  emptyTrainingModuleForm,
  isIsoDate,
  trainingModuleSchema,
  trainingSchema,
} from "./schemas";

const TRAINING_ID = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";

describe("trainingSchema", () => {
  it("trims and stores empty optional fields as null", () => {
    expect(trainingSchema.parse({ ...emptyTrainingForm, name: " Bureautique " })).toEqual({
      name: "Bureautique",
      code: null,
      description: null,
    });
  });

  it("rejects an empty name and a too long code", () => {
    expect(trainingSchema.safeParse(emptyTrainingForm).success).toBe(false);
    const result = trainingSchema.safeParse({
      ...emptyTrainingForm,
      name: "A",
      code: "x".repeat(51),
    });
    expect(result.error?.issues[0]?.message).toBe("planning.errors.codeInvalid");
  });
});

describe("trainingModuleSchema", () => {
  it("accepts hours with a comma or a dot", () => {
    expect(trainingModuleSchema.parse({ name: "Excel", plannedHours: "10,5" }).plannedHours).toBe(
      10.5,
    );
    expect(trainingModuleSchema.parse({ name: "Excel", plannedHours: "35" }).plannedHours).toBe(35);
    expect(
      trainingModuleSchema.parse({ ...emptyTrainingModuleForm, name: "Excel" }).plannedHours,
    ).toBe(null);
  });

  it("rejects zero, negative, too precise or non-numeric hours", () => {
    for (const plannedHours of ["0", "-1", "1.234", "abc", "10000"]) {
      const result = trainingModuleSchema.safeParse({ name: "Excel", plannedHours });
      expect(result.error?.issues[0]?.message).toBe("planning.errors.hoursInvalid");
    }
  });
});

describe("cohortSchema", () => {
  it("requires a training and converts empty fields to null", () => {
    expect(cohortSchema.safeParse({ ...emptyCohortForm, name: "Mars 2027" }).success).toBe(false);
    expect(
      cohortSchema.parse({ ...emptyCohortForm, name: "Mars 2027", trainingId: TRAINING_ID }),
    ).toEqual({
      trainingId: TRAINING_ID,
      name: "Mars 2027",
      startsOn: null,
      endsOn: null,
      defaultCampusId: null,
    });
  });

  it("refuses an end date before the start date", () => {
    const result = cohortDetailsSchema.safeParse({
      name: "G",
      startsOn: "2027-03-10",
      endsOn: "2027-03-01",
      defaultCampusId: "",
    });
    expect(result.error?.issues[0]).toMatchObject({
      message: "planning.errors.endsBeforeStart",
      path: ["endsOn"],
    });
  });
});

describe("isIsoDate", () => {
  it("checks real calendar dates", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2027-13-01")).toBe(false);
    expect(isIsoDate("01/03/2027")).toBe(false);
  });
});
