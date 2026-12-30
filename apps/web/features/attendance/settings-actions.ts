"use server";

import { attendanceSettingsSchema } from "@kozo/shared";
import { redirect } from "next/navigation";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, hasModule, requireCentre } from "@/features/centres/queries";
import { createClient } from "@/lib/supabase/server";

// Centre setting: check the learner's position at scan time. RLS checks the
// permission again (settings / update).
export async function updateAttendanceSettings(
  orgSlug: string,
  _prev: ActionState,
  raw: unknown,
): Promise<ActionState> {
  const centre = await requireCentre(orgSlug);
  if (!can(centre, "settings", "update") || !hasModule(centre, "attendance")) {
    return { error: "common.forbidden" };
  }

  const parsed = attendanceSettingsSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_settings")
    .update({ attendance_geolocation: parsed.data.geolocation })
    .eq("organization_id", centre.organization.id)
    .select("organization_id");
  if (error) {
    if (error.code === "42501") return { error: "common.forbidden" };
    console.error("attendance settings update failed", { code: error.code });
    return { error: "common.genericError" };
  }
  if (data.length === 0) return { error: "common.forbidden" };

  redirect(`/${orgSlug}/settings?notice=saved`);
}
