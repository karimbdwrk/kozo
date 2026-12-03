import { describe, expect, it } from "vitest";

import { attendanceTokenSchema, attestSchema, toAttendanceError } from "./schemas";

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
