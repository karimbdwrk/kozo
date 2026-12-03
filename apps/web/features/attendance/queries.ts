import "server-only";

import {
  attendanceQrSchema,
  sessionAttendanceRowSchema,
  type AttendanceQr,
  type SessionAttendanceRow,
} from "@kozo/shared";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

export type AttendanceBoard = { qr: AttendanceQr; learners: SessionAttendanceRow[] };

// QR code of the moment + learners and their attendance.
export async function getAttendanceBoard(sessionId: string): Promise<AttendanceBoard | null> {
  const supabase = await createClient();
  const [qr, learners] = await Promise.all([
    supabase.rpc("attendance_qr", { p_session_id: sessionId }),
    supabase.rpc("session_attendance", { p_session_id: sessionId }),
  ]);
  if (qr.error || learners.error) return null;
  const parsedQr = z.array(attendanceQrSchema).length(1).safeParse(qr.data);
  const parsedLearners = z.array(sessionAttendanceRowSchema).safeParse(learners.data);
  if (!parsedQr.success || !parsedLearners.success) return null;
  return { qr: parsedQr.data[0] as AttendanceQr, learners: parsedLearners.data };
}
