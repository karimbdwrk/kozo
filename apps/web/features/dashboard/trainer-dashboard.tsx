import { utcToLocal, type MySession } from "@kozo/shared";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { canRunAttendance } from "@/features/attendance/access";
import { FormError } from "@/features/auth/components/form-error";
import { listTrainerCampuses } from "@/features/campuses/trainer-queries";
import type { CentreContext } from "@/features/centres/queries";
import { formatDay } from "@/features/planning/components/page-messages";
import { getPlanningSettings } from "@/features/planning/session-queries";
import { t } from "@/lib/i18n";

import { myMembershipIds, myTeachingWeek } from "./trainer-queries";

function SessionRow({
  session,
  timeZone,
  attendanceHref,
  showDay = false,
}: {
  session: MySession;
  timeZone: string;
  attendanceHref: string | null;
  showDay?: boolean;
}) {
  const time = (iso: string) => utcToLocal(iso, timeZone).time.replace(":", " h ");
  const cancelled = session.status === "cancelled";
  const place =
    session.modality === "remote"
      ? t("dashboard.trainer.remote")
      : [session.room_name, session.campus_name].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <div className="grid gap-0.5">
        <span className="text-muted-foreground text-sm">
          {showDay ? `${formatDay(utcToLocal(session.starts_at, timeZone).date)} · ` : ""}
          {time(session.starts_at)} – {time(session.ends_at)}
          {cancelled ? ` · ${t("dashboard.trainer.cancelled")}` : ""}
        </span>
        <span className={`font-medium ${cancelled ? "line-through" : ""}`}>
          {session.module_name ?? session.cohort_name}
        </span>
        <span className="text-sm">
          {[session.module_name ? session.cohort_name : null, place].filter(Boolean).join(" · ")}
        </span>
      </div>
      {attendanceHref && !cancelled ? (
        <Link href={attendanceHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("dashboard.trainer.openAttendance")}
        </Link>
      ) : null}
    </li>
  );
}

// What a trainer needs on arrival: their campuses and the cours they teach.
export async function TrainerDashboard({ centre }: { centre: CentreContext }) {
  const organizationId = centre.organization.id;
  const [{ timeZone }, membershipIds] = await Promise.all([
    getPlanningSettings(organizationId),
    myMembershipIds(organizationId),
  ]);
  const [campuses, week] = await Promise.all([
    listTrainerCampuses(organizationId, membershipIds),
    myTeachingWeek(organizationId, timeZone),
  ]);
  const attendance = canRunAttendance(centre);
  const slug = centre.organization.slug;

  const todaySessions =
    week?.sessions.filter((s) => utcToLocal(s.starts_at, timeZone).date === week.today) ?? [];
  const laterSessions =
    week?.sessions.filter((s) => utcToLocal(s.starts_at, timeZone).date > week.today) ?? [];

  return (
    <div className="grid max-w-3xl gap-8">
      <section className="grid gap-2" aria-labelledby="campuses-title">
        <h2 id="campuses-title" className="text-lg font-semibold">
          {t("dashboard.trainer.campuses")}
        </h2>
        {campuses.length === 0 ? (
          <p className="text-muted-foreground">{t("dashboard.trainer.noCampus")}</p>
        ) : (
          <p>{campuses.map((c) => c.name).join(", ")}</p>
        )}
      </section>

      {week === null ? (
        <FormError error="common.genericError" />
      ) : (
        <>
          <section className="grid gap-3" aria-labelledby="today-title">
            <h2 id="today-title" className="text-lg font-semibold">
              {t("dashboard.trainer.today").replace("{date}", formatDay(week.today))}
            </h2>
            {todaySessions.length === 0 ? (
              <p className="text-muted-foreground">{t("dashboard.trainer.noCoursToday")}</p>
            ) : (
              <ul className="grid gap-2">
                {todaySessions.map((s) => (
                  <SessionRow
                    key={s.id}
                    session={s}
                    timeZone={timeZone}
                    attendanceHref={attendance ? `/${slug}/attendance/${s.id}` : null}
                  />
                ))}
              </ul>
            )}
          </section>
          <section className="grid gap-3" aria-labelledby="week-title">
            <h2 id="week-title" className="text-lg font-semibold">
              {t("dashboard.trainer.laterThisWeek")}
            </h2>
            {laterSessions.length === 0 ? (
              <p className="text-muted-foreground">{t("dashboard.trainer.noCoursLater")}</p>
            ) : (
              <ul className="grid gap-2">
                {laterSessions.map((s) => (
                  <SessionRow
                    key={s.id}
                    session={s}
                    timeZone={timeZone}
                    attendanceHref={null}
                    showDay
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
