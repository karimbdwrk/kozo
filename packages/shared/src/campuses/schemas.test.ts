import { describe, expect, it } from "vitest";

import { campusSchema, emptyCampusForm, isValidSiret } from "./schemas";

const valid = {
  ...emptyCampusForm,
  name: " Campus Nord ",
  addressLine1: "1 rue de la Paix",
  postalCode: "59000",
  city: "Lille",
};

describe("isValidSiret", () => {
  it("accepts a SIRET with a valid Luhn key", () => {
    expect(isValidSiret("12345678900007")).toBe(true);
    expect(isValidSiret("73282932000074")).toBe(true);
  });

  it("rejects a wrong key, a wrong length or letters", () => {
    expect(isValidSiret("12345678900000")).toBe(false);
    expect(isValidSiret("1234567890000")).toBe(false);
    expect(isValidSiret("1234567890000A")).toBe(false);
  });

  it("applies the La Poste rule", () => {
    expect(isValidSiret("35600000000048")).toBe(true);
    expect(isValidSiret("35600000000010")).toBe(true);
    expect(isValidSiret("35600000000011")).toBe(false);
  });
});

describe("campusSchema", () => {
  it("trims and converts a valid form", () => {
    const result = campusSchema.parse(valid);
    expect(result).toMatchObject({
      name: "Campus Nord",
      addressLine2: null,
      siret: null,
      attendanceRadius: 200,
      latitude: null,
      longitude: null,
    });
  });

  it("removes spaces from the SIRET", () => {
    expect(campusSchema.parse({ ...valid, siret: "123 456 789 00007" }).siret).toBe(
      "12345678900007",
    );
  });

  it("rejects an invalid SIRET", () => {
    const result = campusSchema.safeParse({ ...valid, siret: "12345678900000" });
    expect(result.error?.issues[0]?.message).toBe("campuses.errors.siretInvalid");
  });

  it("rejects a postal code that is not 5 digits", () => {
    expect(campusSchema.safeParse({ ...valid, postalCode: "7500" }).success).toBe(false);
  });

  it("bounds the attendance radius", () => {
    expect(campusSchema.safeParse({ ...valid, attendanceRadius: "49" }).success).toBe(false);
    expect(campusSchema.safeParse({ ...valid, attendanceRadius: "5001" }).success).toBe(false);
    expect(campusSchema.safeParse({ ...valid, attendanceRadius: "abc" }).success).toBe(false);
  });

  it("accepts a comma as decimal separator in coordinates", () => {
    const result = campusSchema.parse({ ...valid, latitude: "50,6292", longitude: "3,0573" });
    expect(result.latitude).toBeCloseTo(50.6292);
    expect(result.longitude).toBeCloseTo(3.0573);
  });

  it("requires both coordinates or none", () => {
    const result = campusSchema.safeParse({ ...valid, latitude: "50.6" });
    expect(result.error?.issues[0]?.message).toBe("campuses.errors.positionIncomplete");
  });

  it("rejects out-of-range coordinates", () => {
    expect(campusSchema.safeParse({ ...valid, latitude: "91", longitude: "3" }).success).toBe(
      false,
    );
  });
});
