"use server";

import {
  attendanceLinkCreatedSchema,
  attestSchema,
  sendAttendanceLinkSchema,
  toAttendanceError,
} from "@kozo/shared";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { requireCentre } from "@/features/centres/queries";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";
import { siteOrigin } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

import { canRunAttendance } from "./access";
import { attendanceLinkEmail } from "./emails";
import { getAttendanceBoard, type AttendanceBoard } from "./queries";

const ERROR_KEYS: Record<string, string> = {
  attendance_reason_required: "attendance.errors.reasonRequired",
  attendance_not_started: "attendance.errors.notStarted",
  attendance_cancelled: "attendance.errors.cancelled",
  attendance_not_enrolled: "attendance.errors.notEnrolled",
  attendance_forbidden: "common.forbidden",
  attendance_ended: "attendance.errors.ended",
  attendance_already_recorded: "attendance.errors.alreadyRecorded",
  attendance_too_many_links: "attendance.errors.tooManyLinks",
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

// Fallback: send the learner a one-time link by e-mail (15 minutes). A new
// link revokes the previous one. If the e-mail cannot be sent, the link is
// revoked at once so it never shows as sent. Logs never contain the address.
export async function sendAttendanceLink(
  orgSlug: string,
  sessionId: string,
  _prev: ActionState,
  raw: unknown,
): Promise<ActionState> {
  const id = await authorize(orgSlug, sessionId);
  if (!id) return { error: "common.forbidden" };
  const parsed = sendAttendanceLinkSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);
  if (!isEmailConfigured()) return { error: "attendance.errors.emailNotConfigured" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_email_link_create", {
    p_session_id: id,
    p_membership_id: parsed.data.membershipId,
  });
  if (error) {
    const key = toAttendanceError(error.message);
    return { error: (key && ERROR_KEYS[key]) ?? "common.genericError" };
  }
  const link = z.array(attendanceLinkCreatedSchema).length(1).safeParse(data);
  if (!link.success) return { error: "common.genericError" };
  const created = link.data[0] as z.infer<typeof attendanceLinkCreatedSchema>;

  const confirmUrl = `${await siteOrigin()}/presence?token=${encodeURIComponent(created.token)}`;
  const sent = await sendEmail(attendanceLinkEmail(created, confirmUrl));
  if (!sent) {
    await supabase.rpc("attendance_email_link_revoke", { p_link_id: created.link_id });
    return { error: "attendance.errors.emailFailed" };
  }
  return { error: null, data: { linkSent: parsed.data.membershipId } };
}
