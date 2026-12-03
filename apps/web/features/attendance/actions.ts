"use server";

import { attestSchema, toAttendanceError } from "@kozo/shared";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { requireCentre } from "@/features/centres/queries";
import { createClient } from "@/lib/supabase/server";

import { canRunAttendance } from "./access";
import { getAttendanceBoard, type AttendanceBoard } from "./queries";

const ERROR_KEYS: Record<string, string> = {
  attendance_reason_required: "attendance.errors.reasonRequired",
  attendance_not_started: "attendance.errors.notStarted",
  attendance_cancelled: "attendance.errors.cancelled",
  attendance_not_enrolled: "attendance.errors.notEnrolled",
  attendance_forbidden: "common.forbidden",
};

async function authorize(orgSlug: string, sessionId: unknown) {
  const centre = await requireCentre(orgSlug);
  if (!canRunAttendance(centre)) return null;
  const parsed = z.uuid().safeParse(sessionId);
  return parsed.success ? parsed.data : null;
}

// Polled by the trainer screen (QR code of the moment + who is present).
export async function fetchAttendanceBoard(
  orgSlug: string,
  sessionId: string,
): Promise<{ board: AttendanceBoard } | { error: string }> {
  const id = await authorize(orgSlug, sessionId);
  if (!id) return { error: "common.forbidden" };
  const board = await getAttendanceBoard(id);
  return board ? { board } : { error: "common.genericError" };
}

// Last resort: the trainer marks a learner present, with a reason.
export async function attestAttendance(
  orgSlug: string,
  sessionId: string,
  _prev: ActionState,
  raw: unknown,
): Promise<ActionState> {
  const id = await authorize(orgSlug, sessionId);
  if (!id) return { error: "common.forbidden" };
  const parsed = attestSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("attendance_attest", {
    p_session_id: id,
    p_membership_id: parsed.data.membershipId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    const key = toAttendanceError(error.message);
    return { error: (key && ERROR_KEYS[key]) ?? "common.genericError" };
  }
  return { error: null, data: { attested: parsed.data.membershipId } };
}
