import { addDays, localToUtcIso, utcToLocal } from "@kozo/shared";
import { AlertTriangle, ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { getMyProfile } from "@/features/account/queries";
import { FormError } from "@/features/auth/components/form-error";
import { can, hasModule, type CentreContext } from "@/features/centres/queries";
import { CARD, firstLetter, Initial, ROW, STRETCHED } from "@/features/planning/components/list-ui";
import { formatPeriod } from "@/features/planning/components/page-messages";
import { formatHours } from "@/features/planning/components/training-summary";
import { getPlanningSettings } from "@/features/planning/session-queries";
import { requireUser } from "@/lib/auth/guards";
import { t } from "@/lib/i18n";

import { HoursChart, type ChartWeek } from "./hours-chart";
import {
  CHART_PAST_WEEKS,
  CHART_WEEKS,
  getStaffDashboard,
  type DashboardSession,
} from "./staff-queries";
import {
  attentionItems,
  hoursDone,
  learnersInTraining,
  ongoingCohorts,
  presenceOf,
  presenceRate,
  trend,
  weeklyHours,
  type Attention,
} from "./staff-stats";

const ATTENTION_LIMIT = 6;

const percent = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const signed = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});
const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const shortDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const weekDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fullDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

// A calendar date (no time zone) as a Date at UTC midnight, for Intl.
function utcDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

// "9 h", "12 h 30"
function hour(time: string): string {
  const [h, m] = time.split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

// ── KPI cards ───────────────────────────────────────────────────────────────

function TrendBadge({
  value,
  unit,
  label,
}: {
  value: number | null;
  unit: "%" | "pt";
  label: string;
}) {
  if (value === null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  // No change: no badge (it would only add noise).
  if (rounded === 0) return null;
  const up = rounded > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums ${
        up
          ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300"
          : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
      }`}
    >
      <Icon aria-hidden className="size-3" />
      {signed.format(rounded)}
      {unit === "%" ? " %" : " pt"}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

function Kpi({
  label,
  value,
  trendValue,
  trendUnit = "%",
  trendLabel,
  footer,
}: {
  label: string;
  value: string;
  trendValue: number | null;
  trendUnit?: "%" | "pt";
  trendLabel: string;
  footer: string;
}) {
  return (
    <div className={`${CARD} grid min-w-0 content-between gap-3 p-4 sm:p-5`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground text-sm">{label}</p>
        <TrendBadge value={trendValue} unit={trendUnit} label={trendLabel} />
      </div>
      <p className="text-2xl leading-none font-semibold tracking-[-0.02em] tabular-nums sm:text-3xl">
        {value}
      </p>
      <p className="text-muted-foreground text-xs leading-relaxed">
        {footer}
        {trendValue !== null && Number.isFinite(trendValue) && Math.round(trendValue) !== 0
          ? ` · ${trendLabel}`
          : ""}
      </p>
    </div>
  );
}

// ── Panels ──────────────────────────────────────────────────────────────────

function Panel({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
        <h2 id={id} className="text-base leading-snug font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 rounded-md text-sm transition-colors duration-150"
    >
      {children}
      <ChevronRight aria-hidden className="size-4" />
    </Link>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground px-4 pb-5 text-sm sm:px-5">{children}</p>;
}

function placeOf(session: DashboardSession): string | null {
  return session.modality === "remote" ? t("planning.calendar.remote") : session.roomName;
}

function TodayList({
  sessions,
  slug,
  timeZone,
  nowIso,
  presence,
}: {
  sessions: DashboardSession[];
  slug: string;
  timeZone: string;
  nowIso: string;
  presence: ((s: DashboardSession) => { present: number; expected: number }) | null;
}) {
  return (
    <ul className="divide-foreground/10 border-foreground/10 divide-y border-t">
      {sessions.map((s) => {
        const cancelled = s.status === "cancelled";
        const started = s.startsAt <= nowIso;
        const p = presence && started && !cancelled ? presence(s) : null;
        return (
          <li key={s.id} className={`${ROW} sm:px-5`}>
            <div className="text-muted-foreground w-14 shrink-0 text-sm tabular-nums">
              <p className="text-foreground font-medium">
                {hour(utcToLocal(s.startsAt, timeZone).time)}
              </p>
              <p className="text-xs">{hour(utcToLocal(s.endsAt, timeZone).time)}</p>
            </div>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p
                className={`font-medium [overflow-wrap:anywhere] ${cancelled ? "text-muted-foreground line-through" : ""}`}
              >
                <Link href={`/${slug}/planning/${s.id}`} className={STRETCHED}>
                  {s.moduleName ?? s.cohortName}
                </Link>
              </p>
              <p className="text-muted-foreground truncate text-sm">
                {[
                  s.moduleName ? s.cohortName : null,
                  s.trainerName ?? t("dashboard.staff.attention.noTrainer"),
                  placeOf(s),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {cancelled ? (
              <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
                {t("planning.calendar.legendCancelled")}
              </span>
            ) : p ? (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                  p.present >= p.expected
                    ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300"
                    : "bg-foreground/[0.07] text-foreground"
                }`}
              >
                {t("dashboard.staff.today.presence")
                  .replace("{present}", String(p.present))
                  .replace("{expected}", String(p.expected))}
              </span>
            ) : null}
            <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
          </li>
        );
      })}
    </ul>
  );
}

function attentionLabel(item: Attention): string {
  if (item.kind === "incomplete") {
    return t("dashboard.staff.attention.incomplete")
      .replace("{present}", String(item.present))
      .replace("{expected}", String(item.expected));
  }
  return t(
    item.kind === "noTrainer"
      ? "dashboard.staff.attention.noTrainer"
      : "dashboard.staff.attention.noRoom",
  );
}

function AttentionList({
  items,
  sessions,
  slug,
  timeZone,
}: {
  items: Attention[];
  sessions: ReadonlyMap<string, DashboardSession>;
  slug: string;
  timeZone: string;
}) {
  return (
    <ul className="divide-foreground/10 border-foreground/10 divide-y border-t">
      {items.map((item) => {
        const s = sessions.get(item.sessionId);
        if (!s) return null;
        const local = utcToLocal(s.startsAt, timeZone);
        return (
          <li key={`${item.kind}-${item.sessionId}`} className={`${ROW} sm:px-5`}>
            <span
              aria-hidden
              className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
                item.kind === "incomplete"
                  ? "bg-foreground/[0.07] text-foreground"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
              }`}
            >
              <AlertTriangle className="size-4" />
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="font-medium [overflow-wrap:anywhere]">
                <Link href={`/${slug}/planning/${s.id}`} className={STRETCHED}>
                  {attentionLabel(item)}
                </Link>
              </p>
              <p className="text-muted-foreground truncate text-sm">
                {[
                  `${weekDay.format(utcDate(local.date))} · ${hour(local.time)}`,
                  s.moduleName ?? s.cohortName,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
          </li>
        );
      })}
    </ul>
  );
}

// ── The dashboard ───────────────────────────────────────────────────────────

// What the centre team (direction, pédagogie, admin) needs on arrival:
// key figures, the week's volume, today's cours, what needs fixing and how
// the running groups are doing. Shown to members who can read the planning.
export async function StaffDashboard({ centre }: { centre: CentreContext }) {
  const organizationId = centre.organization.id;
  const slug = centre.organization.slug;
  const withAttendance = hasModule(centre, "attendance") && can(centre, "attendance", "read");
  const canCreate = can(centre, "planning", "create");

  const user = await requireUser();
  const [profile, { timeZone }] = await Promise.all([
    getMyProfile(user.id),
    getPlanningSettings(organizationId),
  ]);
  const data = await getStaffDashboard(organizationId, timeZone, { withAttendance });

  const greeting = profile?.firstName
    ? t("dashboard.staff.greeting").replace("{name}", profile.firstName)
    : t("dashboard.staff.greetingNoName");

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="grid gap-1">
        <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
          {greeting}
        </h1>
        <p className="text-muted-foreground text-sm first-letter:uppercase">
          {data ? longDay.format(utcDate(data.today)) : null}
          {data ? " · " : ""}
          {centre.organization.name}
        </p>
      </div>
      {canCreate ? (
        <div className="flex flex-wrap gap-2">
          <Link href={`/${slug}/cohorts/new`} className={buttonVariants({ variant: "secondary" })}>
            {t("planning.cohorts.actions.add")}
          </Link>
          <Link href={`/${slug}/planning/new`} className={buttonVariants()}>
            {t("planning.sessions.actions.add")}
          </Link>
        </div>
      ) : null}
    </header>
  );

  if (!data) {
    return (
      <div className="grid gap-6">
        {header}
        <FormError error="common.genericError" />
      </div>
    );
  }

  const { today, nowIso, firstMonday, cohorts, enrolments, sessions, presentBySession } = data;
  const day = (offset: number) => localToUtcIso(addDays(today, offset), "00:00", timeZone);
  const monthAgo = addDays(today, -30);

  // KPIs
  const learnersNow = learnersInTraining(cohorts, enrolments, today, timeZone);
  const learnersBefore = learnersInTraining(cohorts, enrolments, monthAgo, timeZone);
  const running = ongoingCohorts(cohorts, today);
  const runningBefore = ongoingCohorts(cohorts, monthAgo).length;

  const weeks = weeklyHours(sessions, firstMonday, CHART_WEEKS, timeZone);
  const thisWeek = weeks[CHART_PAST_WEEKS] ?? { hours: 0, count: 0 };
  const lastWeek = weeks[CHART_PAST_WEEKS - 1] ?? { hours: 0, count: 0 };

  const presenceNow = presentBySession
    ? presenceRate(sessions, enrolments, presentBySession, day(-30), nowIso)
    : null;
  const presenceBefore = presentBySession
    ? presenceRate(sessions, enrolments, presentBySession, day(-60), day(-30))
    : null;

  // Chart
  const chartWeeks: ChartWeek[] = weeks.map((w, i) => ({
    weekStart: w.weekStart,
    shortLabel: shortDay.format(utcDate(w.weekStart)),
    longLabel: t("dashboard.staff.chart.weekOf").replace(
      "{date}",
      fullDay.format(utcDate(w.weekStart)),
    ),
    hours: w.hours,
    count: w.count,
    when: i < CHART_PAST_WEEKS ? "past" : i === CHART_PAST_WEEKS ? "current" : "future",
  }));

  // Today and attention
  const todaySessions = sessions.filter((s) => utcToLocal(s.startsAt, timeZone).date === today);
  const presence = presentBySession
    ? (s: DashboardSession) => presenceOf(s, enrolments, presentBySession)
    : null;
  const attention = attentionItems(sessions, enrolments, presentBySession, {
    nowIso,
    upcomingUntilIso: day(15),
    pastFromIso: day(-14),
  });
  const sessionsById = new Map(sessions.map((s) => [s.id, s]));

  // Running groups
  const learnerCount = new Map<string, number>();
  for (const e of enrolments) learnerCount.set(e.cohortId, (learnerCount.get(e.cohortId) ?? 0) + 1);
  const rows = running
    .map((c) => {
      const done = hoursDone(data.runningSessions, c.id, nowIso);
      const scheduled = data.runningSessions
        .filter((s) => s.cohortId === c.id && s.status === "planned")
        .reduce((sum, s) => sum + (Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 3_600_000, 0);
      const planned = data.trainingHours.get(c.trainingId) ?? 0;
      const target = planned > 0 ? planned : scheduled;
      const cohortPresence = presentBySession
        ? presenceRate(
            sessions.filter((s) => s.cohortId === c.id),
            enrolments,
            presentBySession,
            day(-30),
            nowIso,
          )
        : null;
      return { cohort: c, done, target, fromTraining: planned > 0, presence: cohortPresence };
    })
    .sort((a, b) => (a.cohort.endsOn ?? "9999").localeCompare(b.cohort.endsOn ?? "9999"));

  return (
    <div className="grid gap-6">
      {header}

      <div
        className={`grid grid-cols-2 gap-3 ${presenceNow ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
      >
        <Kpi
          label={t("dashboard.staff.kpi.learners")}
          value={String(learnersNow)}
          trendValue={trend(learnersNow, learnersBefore)}
          trendLabel={t("dashboard.staff.kpi.vsMonth")}
          footer={t("dashboard.staff.kpi.learnersFooter")}
        />
        <Kpi
          label={t("dashboard.staff.kpi.cohorts")}
          value={String(running.length)}
          trendValue={trend(running.length, runningBefore)}
          trendLabel={t("dashboard.staff.kpi.vsMonth")}
          footer={t("dashboard.staff.kpi.cohortsFooter")}
        />
        <Kpi
          label={t("dashboard.staff.kpi.hours")}
          value={formatHours(Math.round(thisWeek.hours * 10) / 10)}
          trendValue={trend(thisWeek.hours, lastWeek.hours)}
          trendLabel={t("dashboard.staff.kpi.vsWeek")}
          footer={t("dashboard.staff.kpi.hoursFooter").replace("{count}", String(thisWeek.count))}
        />
        {presenceNow ? (
          <Kpi
            label={t("dashboard.staff.kpi.presence")}
            value={presenceNow.rate === null ? "—" : `${percent.format(presenceNow.rate)} %`}
            trendValue={
              presenceNow.rate !== null && presenceBefore?.rate != null
                ? presenceNow.rate - presenceBefore.rate
                : null
            }
            trendUnit="pt"
            trendLabel={t("dashboard.staff.kpi.vsPrevious30")}
            footer={
              presenceNow.rate === null
                ? t("dashboard.staff.kpi.presenceNone")
                : t("dashboard.staff.kpi.presenceFooter")
                    .replace("{present}", String(presenceNow.present))
                    .replace("{expected}", String(presenceNow.expected))
            }
          />
        ) : null}
      </div>

      <section aria-labelledby="chart-title" className={`${CARD} p-4 sm:p-5`}>
        <HoursChart weeks={chartWeeks} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel
          id="today-title"
          title={t("dashboard.staff.today.title")}
          action={
            <PanelLink href={`/${slug}/planning`}>{t("dashboard.staff.today.planning")}</PanelLink>
          }
        >
          {todaySessions.length === 0 ? (
            <Empty>{t("dashboard.staff.today.empty")}</Empty>
          ) : (
            <TodayList
              sessions={todaySessions}
              slug={slug}
              timeZone={timeZone}
              nowIso={nowIso}
              presence={presence}
            />
          )}
        </Panel>

        <Panel
          id="attention-title"
          title={t("dashboard.staff.attention.title")}
          action={
            attention.length > 0 ? (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800 tabular-nums dark:text-amber-300">
                {attention.length}
              </span>
            ) : null
          }
        >
          {attention.length === 0 ? (
            <Empty>
              {t(
                withAttendance
                  ? "dashboard.staff.attention.emptyWithAttendance"
                  : "dashboard.staff.attention.empty",
              )}
            </Empty>
          ) : (
            <>
              <AttentionList
                items={attention.slice(0, ATTENTION_LIMIT)}
                sessions={sessionsById}
                slug={slug}
                timeZone={timeZone}
              />
              {attention.length > ATTENTION_LIMIT ? (
                <p className="text-muted-foreground border-foreground/10 border-t px-4 py-3 text-sm sm:px-5">
                  {attention.length - ATTENTION_LIMIT === 1
                    ? t("dashboard.staff.attention.moreOne")
                    : t("dashboard.staff.attention.more").replace(
                        "{count}",
                        String(attention.length - ATTENTION_LIMIT),
                      )}
                </p>
              ) : null}
            </>
          )}
        </Panel>
      </div>

      <section aria-labelledby="cohorts-title" className="grid gap-3">
        <div className="flex items-end justify-between gap-3 px-1">
          <h2 id="cohorts-title" className="text-lg leading-snug font-semibold tracking-[-0.01em]">
            {t("dashboard.staff.cohorts.title")}
          </h2>
          <PanelLink href={`/${slug}/cohorts`}>{t("dashboard.staff.cohorts.all")}</PanelLink>
        </div>
        {rows.length === 0 ? (
          <p className={`${CARD} text-muted-foreground px-4 py-4 text-sm`}>
            {t("dashboard.staff.cohorts.empty")}
          </p>
        ) : (
          <div className={CARD}>
            <div
              aria-hidden
              className="text-muted-foreground border-foreground/10 hidden grid-cols-[minmax(0,1fr)_6rem_6rem_minmax(0,13rem)_1rem] gap-4 border-b px-5 py-2.5 text-xs font-medium md:grid"
            >
              <span>{t("dashboard.staff.cohorts.group")}</span>
              <span className="text-right">{t("dashboard.staff.cohorts.learners")}</span>
              <span className="text-right">
                {withAttendance ? t("dashboard.staff.cohorts.presence") : ""}
              </span>
              <span>{t("dashboard.staff.cohorts.progress")}</span>
              <span />
            </div>
            <ul className="divide-foreground/10 divide-y">
              {rows.map(({ cohort, done, target, fromTraining, presence: p }) => {
                const ratio = target > 0 ? Math.min(done / target, 1) : 0;
                return (
                  <li
                    key={cohort.id}
                    className={`${ROW} flex-wrap md:grid md:grid-cols-[minmax(0,1fr)_6rem_6rem_minmax(0,13rem)_1rem] md:gap-4 md:px-5`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3 max-md:basis-full">
                      <Initial text={firstLetter(cohort.name)} />
                      <div className="grid min-w-0 gap-0.5">
                        <p className="font-medium [overflow-wrap:anywhere]">
                          <Link href={`/${slug}/cohorts/${cohort.id}`} className={STRETCHED}>
                            {cohort.name}
                          </Link>
                        </p>
                        <p className="text-muted-foreground truncate text-sm">
                          {[cohort.trainingName, formatPeriod(cohort.startsOn, cohort.endsOn)]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm tabular-nums max-md:pl-12 md:text-right">
                      <span className="text-muted-foreground md:sr-only">
                        {t("dashboard.staff.cohorts.learners")} :{" "}
                      </span>
                      {learnerCount.get(cohort.id) ?? 0}
                    </p>
                    <p className="text-sm tabular-nums md:text-right">
                      {p ? (
                        <>
                          <span className="text-muted-foreground md:sr-only">
                            {t("dashboard.staff.cohorts.presence")} :{" "}
                          </span>
                          {p.rate === null ? "—" : `${percent.format(p.rate)} %`}
                        </>
                      ) : null}
                    </p>
                    <div className="grid w-full gap-1.5 max-md:pl-12 md:w-auto">
                      <div
                        role="progressbar"
                        aria-label={t("dashboard.staff.cohorts.progress")}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(ratio * 100)}
                        className="bg-foreground/10 h-1.5 overflow-hidden rounded-full"
                      >
                        <div
                          className="bg-foreground h-full rounded-full"
                          style={{ width: `${ratio * 100}%` }}
                        />
                      </div>
                      <p className="text-muted-foreground text-xs tabular-nums">
                        {target > 0
                          ? t(
                              fromTraining
                                ? "dashboard.staff.cohorts.progressOf"
                                : "dashboard.staff.cohorts.progressOfScheduled",
                            )
                              .replace("{done}", formatHours(Math.round(done * 10) / 10))
                              .replace("{target}", formatHours(Math.round(target * 10) / 10))
                          : t("dashboard.staff.cohorts.noHours")}
                      </p>
                    </div>
                    <ChevronRight
                      aria-hidden
                      className="text-muted-foreground hidden size-4 shrink-0 md:block"
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
