"use client";

import type {
  DatesSetArg,
  DayCellContentArg,
  DayHeaderContentArg,
  EventContentArg,
  EventInput,
  EventSourceFuncArg,
} from "@fullcalendar/core";
import frLocale from "@fullcalendar/core/locales/fr";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { utcToLocal } from "@kozo/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { t } from "@/lib/i18n";

import { fetchCalendarSessions } from "../session-actions";
import type { CalendarSession, SessionFormOptions } from "../session-queries";

type Filters = { cohortId: string; trainerId: string; roomId: string };
const NO_FILTERS: Filters = { cohortId: "", trainerId: "", roomId: "" };

type ViewType = "dayGridMonth" | "timeGridWeek" | "timeGridDay";
const VIEWS: { type: ViewType; label: string }[] = [
  { type: "dayGridMonth", label: "planning.calendar.viewMonth" },
  { type: "timeGridWeek", label: "planning.calendar.viewWeek" },
  { type: "timeGridDay", label: "planning.calendar.viewDay" },
];

const FILTER_CLASS =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 max-w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

// The calendar runs in "UTC" and receives local wall times without offset
// (computed on the server in the centre's time zone): what is shown is the
// centre's local time, whatever the viewer's computer time zone.
const pad = (n: number) => String(n).padStart(2, "0");
const wallDate = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const wallTime = (d: Date) => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });

// Current local time of the centre, as a wall time for the "UTC" calendar.
function centreNow(timeZone: string) {
  return utcToLocal(new Date().toISOString(), timeZone);
}

// "Il est 23 h 47", refreshed every 15 seconds.
function useCentreClock(timeZone: string) {
  const [now, setNow] = useState(() => centreNow(timeZone));
  useEffect(() => {
    const timer = setInterval(() => setNow(centreNow(timeZone)), 15_000);
    return () => clearInterval(timer);
  }, [timeZone]);
  return now;
}

// Its own component: the ticking clock does not re-render the calendar. The
// red dot is the colour of the "now" line in the grid.
function CentreClock({ timeZone }: { timeZone: string }) {
  const clock = useCentreClock(timeZone);
  return (
    <p
      className="text-muted-foreground flex items-center gap-1.5 text-sm tabular-nums"
      aria-live="off"
      suppressHydrationWarning
    >
      <span aria-hidden className="bg-destructive size-1.5 rounded-full" />
      {t("planning.calendar.now").replace("{time}", clock.time.replace(":", " h "))}
    </p>
  );
}

function toEvent(session: CalendarSession): EventInput {
  const cancelled = session.status === "cancelled";
  return {
    id: session.id,
    title: session.moduleName ?? session.cohortName,
    start: session.start,
    end: session.end,
    classNames: [
      "kozo-event",
      cancelled
        ? "kozo-event-cancelled"
        : session.modality === "remote"
          ? "kozo-event-remote"
          : "kozo-event-onsite",
    ],
    extendedProps: session,
  };
}

function EventContent({ event, timeText, view }: EventContentArg) {
  const s = event.extendedProps as CalendarSession;
  const place = s.modality === "remote" ? t("planning.calendar.remote") : s.roomName;
  const details = [s.moduleName ? s.cohortName : null, place, s.trainerName].filter(Boolean);
  const compact = view.type === "dayGridMonth";
  return (
    <div className="overflow-hidden px-1.5 py-1 text-xs leading-snug">
      {timeText ? <p className="tabular-nums opacity-80">{timeText}</p> : null}
      <p className="font-semibold">
        {s.status === "cancelled" ? `${t("planning.calendar.cancelledPrefix")} ` : ""}
        {event.title}
      </p>
      {compact ? null : details.map((d) => <p key={d}>{d}</p>)}
    </div>
  );
}

// "lun. 12" above each column, today's number in a red disc (as the "now" line).
function DayHeader({ date, isToday, view }: DayHeaderContentArg) {
  const day = weekday.format(date);
  if (view.type === "dayGridMonth") return <span className="text-muted-foreground">{day}</span>;
  return (
    <span className="flex items-center justify-center gap-1.5">
      <span className="text-muted-foreground">{day}</span>
      <span
        className={`flex size-7 items-center justify-center rounded-full tabular-nums ${
          isToday ? "bg-destructive font-semibold text-white" : "text-foreground"
        }`}
      >
        {date.getUTCDate()}
      </span>
    </span>
  );
}

function DayCell({ date, isToday }: DayCellContentArg) {
  return (
    <span
      className={`flex size-6 items-center justify-center rounded-full text-xs tabular-nums ${
        isToday ? "bg-destructive font-semibold text-white" : ""
      }`}
    >
      {date.getUTCDate()}
    </span>
  );
}

function Legend() {
  const items = [
    { swatch: "kozo-swatch-onsite", label: "planning.calendar.legendOnsite" },
    { swatch: "kozo-swatch-remote", label: "planning.calendar.legendRemote" },
    { swatch: "kozo-swatch-cancelled", label: "planning.calendar.legendCancelled" },
  ];
  return (
    <ul
      aria-label={t("planning.calendar.legend")}
      className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
    >
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden className={`kozo-swatch ${item.swatch}`} />
          {t(item.label)}
        </li>
      ))}
    </ul>
  );
}

function CalendarFilters({
  filters,
  setFilter,
  clear,
  options,
}: {
  filters: Filters;
  setFilter: (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) => void;
  clear: () => void;
  options: SessionFormOptions;
}) {
  const active = filters.cohortId !== "" || filters.trainerId !== "" || filters.roomId !== "";
  return (
    <div
      className="flex flex-wrap items-end gap-3"
      role="group"
      aria-label={t("planning.calendar.filters")}
    >
      <label className="grid min-w-0 gap-1 text-sm">
        <span className="font-medium">{t("planning.calendar.filterCohort")}</span>
        <select className={FILTER_CLASS} value={filters.cohortId} onChange={setFilter("cohortId")}>
          <option value="">{t("planning.calendar.all")}</option>
          {options.cohorts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm">
        <span className="font-medium">{t("planning.calendar.filterTrainer")}</span>
        <select
          className={FILTER_CLASS}
          value={filters.trainerId}
          onChange={setFilter("trainerId")}
        >
          <option value="">{t("planning.calendar.all")}</option>
          {options.trainers.map((tr) => (
            <option key={tr.membershipId} value={tr.membershipId}>
              {tr.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm">
        <span className="font-medium">{t("planning.calendar.filterRoom")}</span>
        <select className={FILTER_CLASS} value={filters.roomId} onChange={setFilter("roomId")}>
          <option value="">{t("planning.calendar.all")}</option>
          {options.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.campusName} — {r.name}
            </option>
          ))}
        </select>
      </label>
      {active ? (
        <Button type="button" variant="ghost" onClick={clear}>
          {t("planning.calendar.clearFilters")}
        </Button>
      ) : null}
    </div>
  );
}

type Period = { title: string; view: ViewType; hasToday: boolean };

function CalendarToolbar({
  period,
  timeZone,
  onPrev,
  onNext,
  onToday,
  onView,
}: {
  period: Period | null;
  timeZone: string;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onView: (view: ViewType) => void;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="grid min-w-0 gap-0.5">
        {/* The period changes with the arrows: announced politely. */}
        <h2
          aria-live="polite"
          className="min-h-7 text-xl leading-7 font-semibold tracking-[-0.015em] first-letter:uppercase"
        >
          {period?.title ?? ""}
        </h2>
        <div className="flex items-center gap-3">
          <CentreClock timeZone={timeZone} />
          <span className="text-muted-foreground hidden text-sm group-data-[loading]:inline">
            {t("planning.calendar.loading")}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onToday}
          disabled={period?.hasToday ?? true}
        >
          {t("planning.calendar.today")}
        </Button>
        <div className="flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onPrev}
            aria-label={t("planning.calendar.previous")}
            title={t("planning.calendar.previous")}
          >
            <ChevronLeft />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onNext}
            aria-label={t("planning.calendar.next")}
            title={t("planning.calendar.next")}
          >
            <ChevronRight />
          </Button>
        </div>
        {/* A segmented control: the current view is a raised "card" on the track. */}
        <div
          role="group"
          aria-label={t("planning.calendar.views")}
          className="bg-muted flex rounded-lg p-0.5"
        >
          {VIEWS.map((v) => {
            const current = period?.view === v.type;
            return (
              <button
                key={v.type}
                type="button"
                aria-pressed={current}
                onClick={() => onView(v.type)}
                className={`focus-visible:ring-ring/50 h-7 rounded-md px-3 text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none active:duration-0 ${
                  current
                    ? "bg-background text-foreground font-medium shadow-sm"
                    : "text-muted-foreground hover:text-foreground active:bg-background/60"
                }`}
              >
                {t(v.label)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PlanningCalendar({
  orgSlug,
  options,
  initialDate,
  canCreate,
  timeZone,
  showFilters,
}: {
  orgSlug: string;
  options: SessionFormOptions;
  initialDate: string | null;
  canCreate: boolean;
  timeZone: string;
  // Off for a trainer: they only see their own cours.
  showFilters: boolean;
}) {
  const router = useRouter();
  const calendarRef = useRef<FullCalendar>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Opens scrolled one hour before now, so the "now" line is in view.
  const [scrollTime] = useState(() => {
    const hour = Number(centreNow(timeZone).time.slice(0, 2));
    return `${pad(Math.max(0, hour - 1))}:00:00`;
  });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [loadError, setLoadError] = useState(false);
  const [period, setPeriod] = useState<Period | null>(null);

  // The loader is created once, so re-renders (period, errors...) never make
  // FullCalendar refetch. It reads the filters from a ref; a filter change
  // asks for a refetch below.
  const filtersRef = useRef(filters);
  const [events] = useState(
    () =>
      (
        info: EventSourceFuncArg,
        success: (events: EventInput[]) => void,
        failure: (e: Error) => void,
      ) => {
        const { cohortId, trainerId, roomId } = filtersRef.current;
        fetchCalendarSessions(orgSlug, {
          from: wallDate(info.start),
          to: wallDate(info.end),
          ...(cohortId ? { cohortId } : {}),
          ...(trainerId ? { trainerId } : {}),
          ...(roomId ? { roomId } : {}),
        })
          .then((result) => {
            if ("error" in result) throw new Error(result.error);
            setLoadError(false);
            success(result.sessions.map(toEvent));
          })
          .catch((error: unknown) => {
            setLoadError(true);
            failure(error instanceof Error ? error : new Error("load failed"));
          });
      },
  );

  useEffect(() => {
    if (filtersRef.current === filters) return;
    filtersRef.current = filters;
    calendarRef.current?.getApi().refetchEvents();
  }, [filters]);

  const now = useCallback(() => {
    const { date, time } = centreNow(timeZone);
    return `${date}T${time}:00`;
  }, [timeZone]);

  // A phone is too narrow for seven columns: it opens on the day.
  useEffect(() => {
    if (window.matchMedia("(max-width: 639px)").matches) {
      calendarRef.current?.getApi().changeView("timeGridDay");
    }
  }, []);

  const api = () => calendarRef.current?.getApi();

  const onDatesSet = (info: DatesSetArg) => {
    const today = centreNow(timeZone).date;
    setPeriod({
      title: info.view.title,
      view: info.view.type as ViewType,
      hasToday: wallDate(info.view.currentStart) <= today && today < wallDate(info.view.currentEnd),
    });
  };

  const newSessionUrl = (params: Record<string, string>) =>
    `/${orgSlug}/planning/new?${new URLSearchParams(params).toString()}`;

  const setFilter = (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    // data-loading is set directly (no re-render) while sessions load.
    <div ref={rootRef} className="kozo-calendar group grid gap-4">
      {showFilters ? (
        <CalendarFilters
          filters={filters}
          setFilter={setFilter}
          clear={() => setFilters(NO_FILTERS)}
          options={options}
        />
      ) : null}

      <CalendarToolbar
        period={period}
        timeZone={timeZone}
        onPrev={() => api()?.prev()}
        onNext={() => api()?.next()}
        onToday={() => api()?.today()}
        onView={(view) => api()?.changeView(view)}
      />

      {loadError ? <FormError error="planning.calendar.loadError" /> : null}

      <div className="bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1">
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          locale={frLocale}
          timeZone="UTC"
          initialView="timeGridWeek"
          {...(initialDate ? { initialDate } : {})}
          headerToolbar={false}
          datesSet={onDatesSet}
          loading={(isLoading) => {
            rootRef.current?.toggleAttribute("data-loading", isLoading);
            rootRef.current?.setAttribute("aria-busy", String(isLoading));
          }}
          dayHeaderContent={DayHeader}
          dayCellContent={DayCell}
          // Same tinted blocks in the month as in the week.
          views={{ dayGridMonth: { eventDisplay: "block" } }}
          // 24 hours in a scrolling area, so the page stays short.
          height={760}
          firstDay={1}
          // Whole day (evening and night classes exist).
          slotMinTime="00:00:00"
          slotMaxTime="24:00:00"
          scrollTime={scrollTime}
          allDaySlot={false}
          // The red "now" line, in the centre's time (not UTC, not the viewer's).
          nowIndicator
          now={now}
          events={events}
          eventContent={EventContent}
          eventClick={(info) => {
            info.jsEvent.preventDefault();
            router.push(`/${orgSlug}/planning/${info.event.id}`);
          }}
          // Drag over empty hours (week/day) or click a day (month) to plan a cours.
          selectable={canCreate}
          selectMirror
          select={(info) => {
            if (info.view.type === "dayGridMonth") return;
            router.push(
              newSessionUrl({
                date: wallDate(info.start),
                start: wallTime(info.start),
                end: wallTime(info.end),
              }),
            );
          }}
          dateClick={(info: DateClickArg) => {
            if (!canCreate || info.view.type !== "dayGridMonth") return;
            router.push(newSessionUrl({ date: wallDate(info.date) }));
          }}
        />
      </div>

      <Legend />
    </div>
  );
}
