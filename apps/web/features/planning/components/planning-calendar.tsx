"use client";

import type { EventContentArg, EventInput, EventSourceFuncArg } from "@fullcalendar/core";
import frLocale from "@fullcalendar/core/locales/fr";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { FormError } from "@/features/auth/components/form-error";
import { t } from "@/lib/i18n";

import { fetchCalendarSessions } from "../session-actions";
import type { CalendarSession, SessionFormOptions } from "../session-queries";

type Filters = { cohortId: string; trainerId: string; roomId: string };

const FILTER_CLASS =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

// The calendar runs in "UTC" and receives local wall times without offset
// (computed on the server in the centre's time zone): what is shown is the
// centre's local time, whatever the viewer's computer time zone.
const pad = (n: number) => String(n).padStart(2, "0");
const wallDate = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const wallTime = (d: Date) => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;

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
    <div className="overflow-hidden px-1 py-0.5 text-xs leading-tight">
      <p className="font-medium">
        {timeText ? <span className="mr-1 font-normal">{timeText}</span> : null}
        {s.status === "cancelled" ? `${t("planning.calendar.cancelledPrefix")} ` : ""}
        {event.title}
      </p>
      {compact ? null : details.map((d) => <p key={d}>{d}</p>)}
    </div>
  );
}

export function PlanningCalendar({
  orgSlug,
  options,
  initialDate,
  canCreate,
}: {
  orgSlug: string;
  options: SessionFormOptions;
  initialDate: string | null;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>({ cohortId: "", trainerId: "", roomId: "" });
  const [loadError, setLoadError] = useState(false);

  // A new function when the filters change: FullCalendar refetches.
  const events = useCallback(
    (
      info: EventSourceFuncArg,
      success: (events: EventInput[]) => void,
      failure: (e: Error) => void,
    ) => {
      fetchCalendarSessions(orgSlug, {
        from: wallDate(info.start),
        to: wallDate(info.end),
        ...(filters.cohortId ? { cohortId: filters.cohortId } : {}),
        ...(filters.trainerId ? { trainerId: filters.trainerId } : {}),
        ...(filters.roomId ? { roomId: filters.roomId } : {}),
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
    [orgSlug, filters],
  );

  const newSessionUrl = (params: Record<string, string>) =>
    `/${orgSlug}/planning/new?${new URLSearchParams(params).toString()}`;

  const setFilter = (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="grid gap-4">
      <div
        className="flex flex-wrap items-end gap-3"
        role="group"
        aria-label={t("planning.calendar.filters")}
      >
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{t("planning.calendar.filterCohort")}</span>
          <select
            className={FILTER_CLASS}
            value={filters.cohortId}
            onChange={setFilter("cohortId")}
          >
            <option value="">{t("planning.calendar.all")}</option>
            {options.cohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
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
        <label className="grid gap-1 text-sm">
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
      </div>

      {loadError ? <FormError error="planning.calendar.loadError" /> : null}

      <div className="kozo-calendar">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          locale={frLocale}
          timeZone="UTC"
          initialView="timeGridWeek"
          {...(initialDate ? { initialDate } : {})}
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          // 24 hours in a scrolling area, so the page stays short.
          height={760}
          firstDay={1}
          // Whole day (evening and night classes exist); opens scrolled to 8:00.
          slotMinTime="00:00:00"
          slotMaxTime="24:00:00"
          scrollTime="08:00:00"
          allDaySlot={false}
          nowIndicator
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
    </div>
  );
}
