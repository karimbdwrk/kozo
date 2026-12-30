"use server";

import { attendanceLinkTokenSchema, toAttendanceError } from "@kozo/shared";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

const CONFIRM_ERRORS = new Set([
  "attendance_link_invalid",
  "attendance_link_used",
  "attendance_link_expired",
  "attendance_link_revoked",
  "attendance_not_enrolled",
]);

// The learner clicks "Je confirme ma présence" (no sign-in needed: the
// one-time token from the e-mail is the proof). The page then shows the
// result from the database.
export async function confirmAttendanceLink(formData: FormData): Promise<void> {
  const parsed = attendanceLinkTokenSchema.safeParse(formData.get("token"));
  if (!parsed.success) redirect("/presence");
  const back = `/presence?token=${encodeURIComponent(parsed.data)}`;

  const supabase = await createClient();
  const { error } = await supabase.rpc("attendance_email_link_confirm", { p_token: parsed.data });
  if (error) {
    const key = toAttendanceError(error.message);
    const code = key && CONFIRM_ERRORS.has(key) ? key : "network";
    if (code === "network") console.error("attendance link confirm failed", { code: error.code });
    redirect(`${back}&error=${code}`);
  }
  redirect(back);
}
