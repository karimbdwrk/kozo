import { z } from "zod";

// Attendance (émargement). The database decides whether a scan is valid; these
// schemas only check what crosses the boundaries (inputs and RPC rows).

export const ATTENDANCE_METHODS = ["qr", "qr_geo", "email_link", "trainer_attested"] as const;
export type AttendanceMethod = (typeof ATTENDANCE_METHODS)[number];

// Error keys raised by the database functions (exception message).
export const ATTENDANCE_ERRORS = [
  "attendance_invalid_token",
  "attendance_expired_token",
  "attendance_not_enrolled",
  "attendance_window_closed",
  "attendance_cancelled",
  "attendance_not_started",
  "attendance_forbidden",
  "attendance_reason_required",
] as const;
export type AttendanceError = (typeof ATTENDANCE_ERRORS)[number];

export function toAttendanceError(message: string | null | undefined): AttendanceError | null {
  return ATTENDANCE_ERRORS.find((key) => key === message) ?? null;
}

// Current QR code of a cours (public.attendance_qr). token is null outside
// the scan window.
export const attendanceQrSchema = z.object({
  token: z.string().nullable(),
  token_expires_at: z.string().nullable(),
  window_opens_at: z.string(),
  window_closes_at: z.string(),
  server_now: z.string(),
});
export type AttendanceQr = z.infer<typeof attendanceQrSchema>;

// One learner of the cours (public.session_attendance).
export const sessionAttendanceRowSchema = z.object({
  membership_id: z.string(),
  learner_name: z.string().nullable(),
  recorded_at: z.string().nullable(),
  method: z.enum(ATTENDANCE_METHODS).nullable(),
});
export type SessionAttendanceRow = z.infer<typeof sessionAttendanceRowSchema>;

// The trainer attests a learner (last resort): a reason is mandatory.
export const attestSchema = z.object({
  membershipId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(3, "attendance.errors.reasonRequired")
    .max(500, "attendance.errors.reasonTooLong"),
});
export type AttestInput = z.infer<typeof attestSchema>;

// What the learner's app reads in the QR code (checked again by the database).
export const attendanceTokenSchema = z
  .string()
  .regex(/^k1\.[0-9a-f-]{36}\.[0-9]{1,15}\.[A-Za-z0-9_-]{22}$/);
