"use client";

import { useState } from "react";

import { t } from "@/lib/i18n";

export type ChartWeek = {
  weekStart: string;
  // "14 déc." under the bar, "Semaine du 14 décembre" in the tooltip.
  shortLabel: string;
  longLabel: string;
  hours: number;
  count: number;
  when: "past" | "current" | "future";
};

const RANGES = [8, 12] as const;
type Range = (typeof RANGES)[number];

const hoursFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// A round top for the scale: 10, 20, 25, 50, 100…
function niceMax(value: number): number {
  if (value <= 0) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * magnitude >= value) ?? 10;
  return step * magnitude;
}

const BAR: Record<ChartWeek["when"], string> = {
  past: "bg-foreground/70 group-hover/bar:bg-foreground/85",
  current: "bg-foreground",
  future:
    "bg-foreground/15 group-hover/bar:bg-foreground/25 bg-[repeating-linear-gradient(135deg,transparent_0_4px,color-mix(in_oklch,var(--foreground)_10%,transparent)_4px_8px)]",
};

function tooltipText(week: ChartWeek): string {
  return t("dashboard.staff.chart.tooltip")
    .replace("{week}", week.longLabel)
    .replace("{hours}", hoursFormat.format(week.hours))
    .replace("{count}", String(week.count));
}

// Hours of cours per week as bars. Switching the range is instant (all the
// weeks are already here); the bars grow from their current height.
export function HoursChart({ weeks }: { weeks: ChartWeek[] }) {
  const [range, setRange] = useState<Range>(8);
  // The weeks end with the ones to come: the last N always include them.
  const shown = weeks.slice(-range);
  const max = niceMax(Math.max(...shown.map((w) => w.hours)));
  const ticks = [max, max / 2, 0];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 id="chart-title" className="text-base leading-snug font-semibold">
            {t("dashboard.staff.chart.title")}
          </h2>
          <p className="text-muted-foreground text-sm">{t("dashboard.staff.chart.description")}</p>
        </div>
        <div
          role="group"
          aria-label={t("dashboard.staff.chart.range")}
          className="bg-muted inline-flex rounded-lg p-0.5"
        >
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={`focus-visible:ring-ring/50 h-7 rounded-md px-3 text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none active:duration-0 ${
                range === r
                  ? "bg-background text-foreground font-medium shadow-sm"
                  : "text-muted-foreground hover:text-foreground active:bg-background/60"
              }`}
            >
              {t("dashboard.staff.chart.weeks").replace("{count}", String(r))}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 sm:gap-x-3">
        {/* Scale */}
        <div
          aria-hidden
          className="text-muted-foreground flex h-48 flex-col justify-between text-right text-xs whitespace-nowrap tabular-nums"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0"
            >
              {hoursFormat.format(tick)} h
            </span>
          ))}
        </div>

        <div className="relative h-48">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex flex-col justify-between"
          >
            {ticks.map((tick) => (
              <div
                key={tick}
                className={`border-foreground/10 border-t ${tick === 0 ? "" : "border-dashed"}`}
              />
            ))}
          </div>
          <ul
            className="relative flex h-full items-end gap-1.5 sm:gap-2"
            aria-labelledby="chart-title"
          >
            {shown.map((week) => (
              <li
                key={week.weekStart}
                tabIndex={0}
                aria-label={tooltipText(week)}
                className="group/bar focus-visible:ring-ring/50 relative flex h-full min-w-0 flex-1 items-end rounded-md outline-none focus-visible:ring-2"
              >
                <div
                  className={`mx-auto w-full max-w-16 rounded-t-[5px] transition-[height,background-color] duration-300 ease-out motion-reduce:transition-none ${BAR[week.when]}`}
                  style={{
                    height: `${Math.max((week.hours / max) * 100, week.hours > 0 ? 2 : 0)}%`,
                  }}
                />
                {/* Tooltip, on hover and on keyboard focus. */}
                <span
                  aria-hidden
                  className="bg-foreground text-background pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 w-max max-w-44 -translate-x-1/2 rounded-md px-2 py-1 text-xs leading-snug opacity-0 shadow-md transition-opacity duration-100 group-hover/bar:opacity-100 group-focus-visible/bar:opacity-100"
                >
                  {tooltipText(week)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div />
        <ol
          aria-hidden
          className="text-muted-foreground mt-2 flex gap-1.5 text-[0.7rem] sm:gap-2 sm:text-xs"
        >
          {shown.map((week, i) => (
            <li
              key={week.weekStart}
              className={`min-w-0 flex-1 text-center whitespace-nowrap ${week.when === "current" ? "text-foreground font-medium" : ""} ${
                // Small screens: one label out of two (the current week always).
                (shown.length - 1 - i) % 2 === 1 && week.when !== "current"
                  ? "max-sm:invisible"
                  : ""
              }`}
            >
              {week.when === "current" ? t("dashboard.staff.chart.thisWeek") : week.shortLabel}
            </li>
          ))}
        </ol>
      </div>

      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="bg-foreground/70 size-2.5 rounded-sm" />
          {t("dashboard.staff.chart.legendPast")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`size-2.5 rounded-sm ${BAR.future}`} />
          {t("dashboard.staff.chart.legendFuture")}
        </span>
      </div>
    </div>
  );
}
