import "server-only";

import {
  attendanceQrSchema,
  sessionAttendanceRowSchema,
  utcToLocal,
  type AttendanceQr,
  type LocalDate,
  type SessionAttendanceRow,
} from "@kozo/shared";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

export type AttendanceSessionItem = {
  id: string;
  date: LocalDate;
  startTime: string;
  endTime: string;
  cancelled: boolean;
  title: string;
  cohortName: string;
  roomName: string | null;
  trainerName: string | null;
};

const attendanceSessionSchema = z.object({
  id: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.enum(["planned", "cancelled"]),
  cohort_name: z.string(),
  module_name: z.string().nullable(),
  room_name: z.string().nullable(),
  trainer_name: z.string().nullable(),
});

function toItem(row: z.infer<typeof attendanceSessionSchema>, timeZone: string) {
  const start = utcToLocal(row.starts_at, timeZone);
  return {
    id: row.id,
    date: start.date,
    startTime: start.time,
    endTime: utcToLocal(row.ends_at, timeZone).time,
    cancelled: row.status === "cancelled",
    title: row.module_name ?? row.cohort_name,
    cohortName: row.cohort_name,
    roomName: row.room_name,
    trainerName: row.trainer_name,
  } satisfies AttendanceSessionItem;
}

// Cours whose attendance the user can run (a trainer: their own), read
// through public.attendance_sessions.
export async function listAttendanceSessions(
  organizationId: string,
  fromIso: string,
  toIso: string,
  timeZone: string,
): Promise<AttendanceSessionItem[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_sessions", {
    p_org: organizationId,
    p_from: fromIso,
    p_to: toIso,
  });
  if (error) return null;
  const parsed = z.array(attendanceSessionSchema).safeParse(data);
  return parsed.success ? parsed.data.map((row) => toItem(row, timeZone)) : null;
}

// One cours, if the user can run its attendance (null otherwise).
export async function getAttendanceSession(
  organizationId: string,
  sessionId: string,
  timeZone: string,
): Promise<AttendanceSessionItem | null> {
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("sessions")
    .select("starts_at")
    .eq("organization_id", organizationId)
    .eq("id", sessionId)
    .maybeSingle();
  if (!session) return null;
  const startsAt = new Date(session.starts_at).getTime();
  const items = await listAttendanceSessions(
    organizationId,
    new Date(startsAt - 60_000).toISOString(),
    new Date(startsAt + 60_000).toISOString(),
    timeZone,
  );
  return items?.find((item) => item.id === sessionId) ?? null;
}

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
