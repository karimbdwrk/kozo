import { addDays, localToUtcIso, utcToLocal } from "@kozo/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { requireCentre } from "@/features/centres/queries";
import { canRunAttendance } from "@/features/attendance/access";
import { listAttendanceSessions } from "@/features/attendance/queries";
import { getPlanningSettings } from "@/features/planning/session-queries";
import { FormError } from "@/features/auth/components/form-error";
import { t } from "@/lib/i18n";

async function TodayList({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  if (!canRunAttendance(centre)) notFound();

  const { timeZone } = await getPlanningSettings(centre.organization.id);
  const today = utcToLocal(new Date().toISOString(), timeZone).date;
  const sessions = await listAttendanceSessions(
    centre.organization.id,
    localToUtcIso(today, "00:00", timeZone),
    localToUtcIso(addDays(today, 1), "00:00", timeZone),
    timeZone,
  );

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("attendance.today.title")}</h1>
        <p className="text-muted-foreground">{t("attendance.today.hint")}</p>
      </div>
      {sessions === null ? (
        <FormError error="common.genericError" />
      ) : sessions.length === 0 ? (
        <p className="text-muted-foreground">{t("attendance.today.empty")}</p>
      ) : (
        <ul className="grid max-w-2xl gap-3">
          {sessions.map((session) => (
            <li key={session.id}>
              <Link
                href={`/${orgSlug}/attendance/${session.id}`}
                className="hover:bg-muted grid gap-1 rounded-lg border p-4"
              >
                <span className="text-muted-foreground text-sm">
                  {session.startTime.replace(":", " h ")} – {session.endTime.replace(":", " h ")}
                  {session.cancelled ? ` · ${t("attendance.today.cancelled")}` : ""}
                </span>
                <span className="font-semibold">{session.title}</span>
                <span className="text-sm">
                  {[session.cohortName, session.roomName, session.trainerName]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AttendancePage({ params }: PageProps<"/[orgSlug]/attendance">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <TodayList params={params} />
      </Suspense>
    </main>
  );
}
