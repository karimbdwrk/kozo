import { localToUtcIso } from "@kozo/shared";
import {
  BookOpen,
  ChevronRight,
  ExternalLink,
  MapPin,
  StickyNote,
  User,
  Users,
  Video,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ComponentType, type ReactNode } from "react";
import { z } from "zod";

import { Button, buttonVariants } from "@/components/ui/button";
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
import {
  BackLink,
  CARD,
  PAGE_TITLE,
  ROW,
  Section,
  STATIC_ROW,
  STRETCHED,
} from "@/features/planning/components/list-ui";
import { PageMessages } from "@/features/planning/components/page-messages";
import { SessionForm } from "@/features/planning/components/session-form";
import { setSessionCancelled, updateSession } from "@/features/planning/session-actions";
import {
  getPlanningSettings,
  getSession,
  getSessionFormOptions,
} from "@/features/planning/session-queries";
import { isEmailConfigured } from "@/lib/email/send";
import { t, type MessageKey } from "@/lib/i18n";

type Timing = "upcoming" | "ongoing" | "finished" | "cancelled";

const TIMING: Record<Timing, { label: MessageKey; tone: string }> = {
  upcoming: {
    label: "planning.sessions.timing.upcoming",
    tone: "bg-foreground/[0.07] text-foreground",
  },
  ongoing: {
    label: "planning.sessions.timing.ongoing",
    tone: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  },
  finished: { label: "planning.sessions.timing.finished", tone: "bg-muted text-muted-foreground" },
  cancelled: {
    label: "planning.calendar.legendCancelled",
    tone: "bg-destructive/10 text-destructive",
  },
};

const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatLongDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return longDay.format(new Date(Date.UTC(y, m - 1, d)));
}

// "9 h", "12 h 30"
function hour(time: string): string {
  const [h, m] = time.split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

// One line of the cours' card: an icon, a small label, the value.
function Fact({
  icon: Icon,
  label,
  children,
  href,
  muted,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  children: ReactNode;
  href?: string;
  muted?: boolean;
}) {
  return (
    <li className={`bg-card ${href ? ROW : STATIC_ROW}`}>
      <span
        aria-hidden
        className="bg-foreground/[0.07] text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg"
      >
        <Icon aria-hidden className="size-4" />
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-muted-foreground text-xs">{label}</p>
        <p
          className={`font-medium [overflow-wrap:anywhere] ${muted ? "text-muted-foreground font-normal" : ""}`}
        >
          {href ? (
            <Link href={href} className={STRETCHED}>
              {children}
            </Link>
          ) : (
            children
          )}
        </p>
      </div>
      {href ? <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" /> : null}
    </li>
  );
}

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

  // Where the cours stands right now (centre's time zone).
  const nowIso = new Date().toISOString();
  const tz = settings.timeZone;
  const startsIso = localToUtcIso(session.date, session.formValues.startTime, tz);
  const endsIso = localToUtcIso(session.date, session.formValues.endTime, tz);
  const timing: Timing = cancelled
    ? "cancelled"
    : nowIso < startsIso
      ? "upcoming"
      : nowIso < endsIso
        ? "ongoing"
        : "finished";

  const remote = session.formValues.modality === "remote";
  const notes = session.formValues.notes.trim();
  const cancelAction = setSessionCancelled.bind(null, orgSlug, session.id, !cancelled);

  return (
    <div className="grid gap-10">
      <header className="grid gap-3">
        <BackLink href={`/${orgSlug}/planning?date=${session.date}`}>
          {t("planning.sessions.backShort")}
        </BackLink>
        <div className="grid gap-1.5">
          <h1 className={`${PAGE_TITLE} ${cancelled ? "text-muted-foreground line-through" : ""}`}>
            {session.moduleName ?? session.cohortName}
          </h1>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="first-letter:uppercase">{formatLongDay(session.date)}</span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {hour(session.startTime)} – {hour(session.endTime)}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${TIMING[timing].tone}`}
            >
              {timing === "ongoing" ? (
                <span
                  aria-hidden
                  className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
                />
              ) : null}
              {t(TIMING[timing].label)}
            </span>
          </p>
        </div>
      </header>

      <PageMessages searchParams={await searchParams} />

      {cancelled ? (
        <div
          className={`${CARD} flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5`}
        >
          <div className="grid min-w-0 flex-1 basis-72 gap-0.5">
            <p className="font-medium">{t("planning.sessions.detail.cancelledTitle")}</p>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {t("planning.sessions.detail.restoreHint")}
            </p>
          </div>
          {canUpdate ? (
            <form action={cancelAction}>
              <Button type="submit">{t("planning.sessions.actions.restore")}</Button>
            </form>
          ) : null}
        </div>
      ) : null}

      {/* Two columns of facts on wide screens; the 1px gaps draw the dividers. */}
      <ul className={`${CARD} bg-foreground/10 grid gap-px sm:grid-cols-2`}>
        <Fact
          icon={Users}
          label={t("planning.sessions.fields.cohort")}
          href={
            access === "team" ? `/${orgSlug}/cohorts/${session.formValues.cohortId}` : undefined
          }
        >
          {session.cohortName}
        </Fact>
        <Fact
          icon={BookOpen}
          label={t("planning.sessions.fields.module")}
          muted={!session.moduleName}
        >
          {session.moduleName ?? t("planning.sessions.fields.noModule")}
        </Fact>
        <Fact
          icon={User}
          label={t("planning.sessions.fields.trainer")}
          muted={!session.trainerName}
        >
          {session.trainerName ?? t("planning.sessions.fields.noTrainer")}
        </Fact>
        {remote ? (
          <li className={`bg-card ${STATIC_ROW}`}>
            <span
              aria-hidden
              className="bg-foreground/[0.07] text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg"
            >
              <Video aria-hidden className="size-4" />
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="text-muted-foreground text-xs">{t("planning.sessions.fields.place")}</p>
              <p className="font-medium">{t("planning.calendar.remote")}</p>
            </div>
            {session.visioUrl && !cancelled ? (
              <a
                href={session.visioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ size: "sm" })}
              >
                {t("planning.sessions.detail.joinVisio")}
                <ExternalLink aria-hidden className="size-3.5" />
                <span className="sr-only"> {t("planning.sessions.detail.newTab")}</span>
              </a>
            ) : null}
          </li>
        ) : (
          <Fact icon={MapPin} label={t("planning.sessions.fields.place")} muted={!session.roomName}>
            {session.roomName ?? t("planning.sessions.fields.noRoom")}
          </Fact>
        )}
        {notes ? (
          <li className={`bg-card ${STATIC_ROW} items-start sm:col-span-2`}>
            <span
              aria-hidden
              className="bg-foreground/[0.07] text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg"
            >
              <StickyNote aria-hidden className="size-4" />
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="text-muted-foreground text-xs">{t("planning.sessions.detail.notes")}</p>
              <p className="leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
                {notes}
              </p>
            </div>
          </li>
        ) : null}
      </ul>

      {attendanceBoard !== undefined ? (
        <Section id="attendance-title" title={t("attendance.board.title")}>
          {attendanceBoard ? (
            <AttendanceBoard
              initialBoard={attendanceBoard}
              timeZone={tz}
              load={fetchAttendanceBoard.bind(null, orgSlug, session.id)}
              attest={attestAttendance.bind(null, orgSlug, session.id)}
              sendLink={
                isEmailConfigured() ? sendAttendanceLink.bind(null, orgSlug, session.id) : null
              }
            />
          ) : (
            <FormError error="common.genericError" />
          )}
        </Section>
      ) : null}

      {canUpdate && options && !cancelled ? (
        <Section
          id="edit-title"
          title={t("planning.sessions.detail.editTitle")}
          hint={session.seriesId ? t("planning.sessions.detail.seriesHint") : undefined}
        >
          <SessionForm
            mode="edit"
            action={updateSession.bind(null, orgSlug, session.id)}
            options={options}
            halfDays={settings.halfDays}
            defaultValues={session.formValues}
            submitLabel="planning.actions.save"
          />
        </Section>
      ) : null}

      {canUpdate && !cancelled ? (
        <section
          aria-labelledby="cancel-title"
          className={`${CARD} flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5`}
        >
          <div className="grid min-w-0 flex-1 basis-72 gap-0.5">
            <h2 id="cancel-title" className="font-medium">
              {t("planning.sessions.actions.cancel")}
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {t("planning.sessions.detail.cancelHint")}
            </p>
          </div>
          <form action={cancelAction}>
            <Button type="submit" variant="destructive">
              {t("planning.sessions.actions.cancel")}
            </Button>
          </form>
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
    <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <SessionDetail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
