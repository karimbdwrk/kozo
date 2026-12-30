import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AttendanceSettingsForm } from "@/features/attendance/components/attendance-settings-form";
import { getAttendanceSettings } from "@/features/attendance/queries";
import { updateAttendanceSettings } from "@/features/attendance/settings-actions";
import { hasModule, requireCentre, requirePermission } from "@/features/centres/queries";
import { HalfDaysForm } from "@/features/planning/components/half-days-form";
import { PageMessages } from "@/features/planning/components/page-messages";
import { updateHalfDays } from "@/features/planning/session-actions";
import { getPlanningSettings } from "@/features/planning/session-queries";
import { t } from "@/lib/i18n";

async function Settings({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "settings", "update");
  // One section per module: nothing to set when none of them is on.
  const planning = hasModule(centre, "planning");
  const attendance = hasModule(centre, "attendance");
  if (!planning && !attendance) notFound();

  const [planningSettings, attendanceSettings] = await Promise.all([
    planning ? getPlanningSettings(centre.organization.id) : null,
    attendance ? getAttendanceSettings(centre.organization.id) : null,
  ]);

  return (
    <div className="grid gap-10">
      <div className="grid gap-4">
        <h1 className="text-2xl font-semibold">{t("planning.settings.title")}</h1>
        <PageMessages searchParams={await searchParams} />
      </div>
      {planningSettings ? (
        <section className="grid gap-4" aria-labelledby="half-days-title">
          <div className="grid gap-1">
            <h2 id="half-days-title" className="text-lg font-semibold">
              {t("planning.settings.halfDaysTitle")}
            </h2>
            <p className="text-muted-foreground max-w-2xl text-sm">
              {t("planning.settings.halfDaysIntro")}
            </p>
          </div>
          <HalfDaysForm
            action={updateHalfDays.bind(null, orgSlug)}
            defaultValues={planningSettings.halfDays}
          />
        </section>
      ) : null}
      {attendanceSettings ? (
        <section className="grid gap-4" aria-labelledby="attendance-settings-title">
          <div className="grid gap-1">
            <h2 id="attendance-settings-title" className="text-lg font-semibold">
              {t("attendance.settings.title")}
            </h2>
            <p className="text-muted-foreground max-w-2xl text-sm">
              {t("attendance.settings.intro")}
            </p>
          </div>
          {attendanceSettings.geolocation && attendanceSettings.campusesWithoutPosition > 0 ? (
            <p className="max-w-2xl text-sm" role="status">
              {t("attendance.settings.campusesWithoutPosition").replace(
                "{count}",
                String(attendanceSettings.campusesWithoutPosition),
              )}{" "}
              <Link href={`/${orgSlug}/campuses`} className="underline">
                {t("attendance.settings.campusesLink")}
              </Link>
            </p>
          ) : null}
          <AttendanceSettingsForm
            action={updateAttendanceSettings.bind(null, orgSlug)}
            defaultGeolocation={attendanceSettings.geolocation}
          />
        </section>
      ) : null}
    </div>
  );
}

export default function SettingsPage({ params, searchParams }: PageProps<"/[orgSlug]/settings">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Settings params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
