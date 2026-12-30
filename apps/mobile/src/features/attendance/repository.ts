import {
  ATTENDANCE_GEO_STATUSES,
  attendanceTokenSchema,
  toAttendanceError,
  type AttendanceGeoStatus,
  type ScanLocation,
} from "@kozo/shared";
import { z } from "zod";

import { supabase } from "@/lib/supabase";

// The app only sends what the QR code contains (and the position when the
// centre asks for it): the database decides whether the scan is valid (right
// cours, first 15 minutes, QR code still valid) and whether it is in the zone.

export type ScanResult =
  | {
      ok: true;
      recordedAt: string;
      alreadyRecorded: boolean;
      geoStatus: AttendanceGeoStatus | null;
    }
  | { ok: false; error: string };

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
  geo_status: z.enum(ATTENDANCE_GEO_STATUSES).nullable(),
});

// Any QR code can be pointed at: only Kozo attendance codes are sent.
export function isAttendanceCode(data: string): boolean {
  return attendanceTokenSchema.safeParse(data).success;
}

// Does one of the user's centres check the position at scan time? Any error
// counts as "no": the scan then goes without position (and says so).
export async function isLocationWanted(): Promise<boolean> {
  const { data, error } = await supabase.rpc("attendance_location_wanted");
  return !error && data === true;
}

export async function scanAttendance(
  token: string,
  location: ScanLocation | null,
): Promise<ScanResult> {
  if (!isAttendanceCode(token)) return { ok: false, error: "attendance.errors.notKozo" };
  const { data, error } = await supabase.rpc("attendance_scan", {
    p_token: token,
    ...(location
      ? {
          p_latitude: location.latitude,
          p_longitude: location.longitude,
          p_accuracy_m: location.accuracyM,
        }
      : {}),
  });
  if (error) {
    const key = toAttendanceError(error.message);
    return { ok: false, error: (key && ERROR_KEYS[key]) ?? "attendance.errors.network" };
  }
  const parsed = z.array(scanRowSchema).length(1).safeParse(data);
  if (!parsed.success) return { ok: false, error: "common.genericError" };
  const row = parsed.data[0] as z.infer<typeof scanRowSchema>;
  return {
    ok: true,
    recordedAt: row.recorded_at,
    alreadyRecorded: row.already_recorded,
    geoStatus: row.geo_status,
  };
}
