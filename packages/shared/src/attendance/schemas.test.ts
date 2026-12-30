import { describe, expect, it } from "vitest";

import {
  attendanceLinkInfoSchema,
  attendanceLinkTokenSchema,
  attendanceSettingsSchema,
  attendanceTokenSchema,
  attestSchema,
  scanLocationSchema,
  sessionAttendanceRowSchema,
  toAttendanceError,
} from "./schemas";

describe("attestSchema", () => {
  const membershipId = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";

  it("requires a reason", () => {
    expect(attestSchema.safeParse({ membershipId, reason: "  " }).success).toBe(false);
  });

  it("trims the reason", () => {
    expect(attestSchema.parse({ membershipId, reason: "  Téléphone déchargé " }).reason).toBe(
      "Téléphone déchargé",
    );
  });
});

describe("toAttendanceError", () => {
  it("keeps known keys only", () => {
    expect(toAttendanceError("attendance_window_closed")).toBe("attendance_window_closed");
    expect(toAttendanceError("some internal detail")).toBeNull();
  });
});

describe("attendanceTokenSchema", () => {
  it("accepts the database format and rejects anything else", () => {
    const token = "k1.6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b.123456789.AbCdEfGhIjKlMnOpQrSt_-";
    expect(attendanceTokenSchema.safeParse(token).success).toBe(true);
    expect(attendanceTokenSchema.safeParse("https://evil.example").success).toBe(false);
  });
});

describe("scanLocationSchema", () => {
  it("accepts a real position and rejects impossible ones", () => {
    expect(
      scanLocationSchema.safeParse({ latitude: 48.8566, longitude: 2.3522, accuracyM: 12 }).success,
    ).toBe(true);
    expect(
      scanLocationSchema.safeParse({ latitude: 95, longitude: 2.3522, accuracyM: 12 }).success,
    ).toBe(false);
    expect(
      scanLocationSchema.safeParse({ latitude: 48.8566, longitude: 2.3522, accuracyM: -1 }).success,
    ).toBe(false);
  });
});

describe("attendanceSettingsSchema", () => {
  it("reads a checkbox: checked is on, missing is off", () => {
    expect(attendanceSettingsSchema.parse({ geolocation: "on" }).geolocation).toBe(true);
    expect(attendanceSettingsSchema.parse({}).geolocation).toBe(false);
  });
});

describe("sessionAttendanceRowSchema", () => {
  it("reads the result of the position check", () => {
    const row = sessionAttendanceRowSchema.parse({
      membership_id: "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b",
      learner_name: "Léa",
      recorded_at: "2026-12-30T09:02:00Z",
      method: "qr",
      geo_status: "out_of_zone",
      geo_distance_m: 1200,
      link_expires_at: null,
    });
    expect(row.geo_status).toBe("out_of_zone");
    expect(toAttendanceError("attendance_invalid_location")).toBe("attendance_invalid_location");
  });
});

describe("attendanceLinkTokenSchema", () => {
  it("accepts the database format only", () => {
    expect(attendanceLinkTokenSchema.safeParse("A".repeat(43)).success).toBe(true);
    expect(attendanceLinkTokenSchema.safeParse("A".repeat(42)).success).toBe(false);
    expect(attendanceLinkTokenSchema.safeParse(`${"A".repeat(42)}/`).success).toBe(false);
  });
});

describe("attendanceLinkInfoSchema", () => {
  it("reads an invalid link (no details)", () => {
    const info = attendanceLinkInfoSchema.parse({
      status: "invalid",
      learner_first_name: null,
      centre_name: null,
      cohort_name: null,
      module_name: null,
      starts_at: null,
      expires_at: null,
      time_zone: null,
    });
    expect(info.status).toBe("invalid");
  });
});
