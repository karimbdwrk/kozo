import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { canRunAttendance } from "@/features/attendance/access";
import {
  attestAttendance,
  fetchAttendanceBoard,
  sendAttendanceLink,
} from "@/features/attendance/actions";
import { AttendanceBoard } from "@/features/attendance/components/attendance-board";
import { getAttendanceBoard } from "@/features/attendance/queries";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre } from "@/features/centres/queries";
import { myMembershipIds } from "@/features/dashboard/trainer-queries";
import { planningAccess } from "@/features/planning/access";
import { formatDay, PageMessages } from "@/features/planning/components/page-messages";
import { SessionForm } from "@/features/planning/components/session-form";
import { setSessionCancelled, updateSession } from "@/features/planning/session-actions";
import {
  getPlanningSettings,
  getSession,
  getSessionFormOptions,
} from "@/features/planning/session-queries";
import { isEmailConfigured } from "@/lib/email/send";
import { t } from "@/lib/i18n";

async function SessionDetail({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; sessionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug, sessionId } = await params;
  const centre = await requireCentre(orgSlug);
  const access = planningAccess(centre);
  if (!access) notFound();

  if (!z.uuid().safeParse(sessionId).success) notFound();
  const settings = await getPlanningSettings(centre.organization.id);
  const session = await getSession(centre.organization.id, sessionId, settings.timeZone);
  if (!session) notFound();
  // A trainer opens only the cours they teach.
  if (access === "trainer") {
    const mine = await myMembershipIds(centre.organization.id);
    if (!session.trainerMembershipId || !mine.includes(session.trainerMembershipId)) notFound();
  }

  const canUpdate = access === "team" && can(centre, "planning", "update");
  const cancelled = session.status === "cancelled";
  const loaded = canUpdate ? await getSessionFormOptions(centre.organization.id) : null;
  // A cours planned before "trainers only" may have a staff member: keep them
  // selectable so saving other changes does not silently remove them.
  const currentTrainer = session.formValues.trainerMembershipId;
  const options =
    loaded && currentTrainer && !loaded.trainers.some((tr) => tr.membershipId === currentTrainer)
      ? {
          ...loaded,
          trainers: [
            ...loaded.trainers,
            {
              membershipId: currentTrainer,
              label: t("planning.sessions.fields.formerTrainer").replace(
                "{name}",
                session.trainerName ?? "",
              ),
              campusIds: [],
            },
          ],
        }
      : loaded;

  // Group list + QR code, on the cours itself (undefined = not shown).
  const attendanceBoard =
    canRunAttendance(centre) && !cancelled ? await getAttendanceBoard(session.id) : undefined;

  const facts: [string, string][] = [
    [t("planning.sessions.fields.cohort"), session.cohortName],
    [
      t("planning.sessions.fields.module"),
      session.moduleName ?? t("planning.sessions.fields.noModule"),
    ],
    [
      t("planning.sessions.fields.trainer"),
      session.trainerName ?? t("planning.sessions.fields.noTrainer"),
    ],
    [
      t("planning.sessions.fields.place"),
      session.visioUrl
        ? t("planning.calendar.remote")
        : (session.roomName ?? t("planning.sessions.fields.noRoom")),
    ],
  ];

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <Link
          href={`/${orgSlug}/planning?date=${session.date}`}
          className="text-muted-foreground text-sm hover:underline"
        >
          {t("planning.sessions.back")}
        </Link>
        <h1 className="text-2xl font-semibold">
          {cancelled ? `${t("planning.calendar.cancelledPrefix")} ` : ""}
          {session.moduleName ?? session.cohortName}
        </h1>
        <p className="text-muted-foreground">
          {t("planning.sessions.detail.when")
            .replace("{date}", formatDay(session.date))
            .replace("{start}", session.startTime.replace(":", " h "))
            .replace("{end}", session.endTime.replace(":", " h "))}
        </p>
      </div>
      <PageMessages searchParams={await searchParams} />

      <dl className="grid max-w-2xl gap-3 sm:grid-cols-[12rem_1fr]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground text-sm">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        {session.visioUrl ? (
          <div className="contents">
            <dt className="text-muted-foreground text-sm">
              {t("planning.sessions.fields.visioUrl")}
            </dt>
            <dd>
              <a
                href={session.visioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {session.visioUrl}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>

      {attendanceBoard !== undefined ? (
        <section className="grid gap-4" aria-labelledby="attendance-title">
          <h2 id="attendance-title" className="text-xl font-semibold">
            {t("attendance.board.title")}
          </h2>
          {attendanceBoard ? (
            <AttendanceBoard
              initialBoard={attendanceBoard}
              timeZone={settings.timeZone}
              load={fetchAttendanceBoard.bind(null, orgSlug, session.id)}
              attest={attestAttendance.bind(null, orgSlug, session.id)}
              sendLink={
                isEmailConfigured() ? sendAttendanceLink.bind(null, orgSlug, session.id) : null
              }
            />
          ) : (
            <FormError error="common.genericError" />
          )}
        </section>
      ) : null}

      {canUpdate ? (
        <form action={setSessionCancelled.bind(null, orgSlug, session.id, !cancelled)}>
          <Button type="submit" variant={cancelled ? "outline" : "destructive"}>
            {cancelled
              ? t("planning.sessions.actions.restore")
              : t("planning.sessions.actions.cancel")}
          </Button>
          <p className="text-muted-foreground mt-2 text-sm">
            {cancelled
              ? t("planning.sessions.detail.restoreHint")
              : t("planning.sessions.detail.cancelHint")}
          </p>
        </form>
      ) : null}

      {canUpdate && options && !cancelled ? (
        <section className="grid gap-4" aria-labelledby="edit-title">
          <h2 id="edit-title" className="text-lg font-semibold">
            {t("planning.sessions.detail.editTitle")}
          </h2>
          {session.seriesId ? (
            <p className="text-muted-foreground text-sm">
              {t("planning.sessions.detail.seriesHint")}
            </p>
          ) : null}
          <SessionForm
            mode="edit"
            action={updateSession.bind(null, orgSlug, session.id)}
            options={options}
            halfDays={settings.halfDays}
            defaultValues={session.formValues}
            submitLabel="planning.actions.save"
          />
        </section>
      ) : null}
    </div>
  );
}

export default function SessionPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/planning/[sessionId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <SessionDetail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
