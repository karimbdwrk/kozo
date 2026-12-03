import { attendanceTokenSchema, toAttendanceError } from "@kozo/shared";
import { z } from "zod";

import { supabase } from "@/lib/supabase";

// The app only sends what the QR code contains: the database decides whether
// the scan is valid (right cours, first 15 minutes, QR code still valid).

export type ScanResult =
  { ok: true; recordedAt: string; alreadyRecorded: boolean } | { ok: false; error: string };

const ERROR_KEYS: Record<string, string> = {
  attendance_invalid_token: "attendance.errors.invalid",
  attendance_expired_token: "attendance.errors.expired",
  attendance_not_enrolled: "attendance.errors.notEnrolled",
  attendance_window_closed: "attendance.errors.windowClosed",
  attendance_cancelled: "attendance.errors.cancelled",
};

const scanRowSchema = z.object({
  session_id: z.string(),
  recorded_at: z.string(),
  already_recorded: z.boolean(),
});

// Any QR code can be pointed at: only Kozo attendance codes are sent.
export function isAttendanceCode(data: string): boolean {
  return attendanceTokenSchema.safeParse(data).success;
}

export async function scanAttendance(token: string): Promise<ScanResult> {
  if (!isAttendanceCode(token)) return { ok: false, error: "attendance.errors.notKozo" };
  const { data, error } = await supabase.rpc("attendance_scan", { p_token: token });
  if (error) {
    const key = toAttendanceError(error.message);
    return { ok: false, error: (key && ERROR_KEYS[key]) ?? "attendance.errors.network" };
  }
  const parsed = z.array(scanRowSchema).length(1).safeParse(data);
  if (!parsed.success) return { ok: false, error: "common.genericError" };
  const row = parsed.data[0] as z.infer<typeof scanRowSchema>;
  return { ok: true, recordedAt: row.recorded_at, alreadyRecorded: row.already_recorded };
}
