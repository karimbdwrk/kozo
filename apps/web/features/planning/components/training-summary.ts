import { t } from "@/lib/i18n";

const hoursFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

// "38,5 h"
export function formatHours(hours: number): string {
  return t("planning.trainings.list.hours").replace("{hours}", hoursFormat.format(hours));
}

// "4 modules · 32 h · 2 groupes": what a training holds, at a glance.
export function summarizeTraining({
  moduleCount,
  plannedHours,
  cohortCount,
}: {
  moduleCount: number;
  plannedHours: number;
  cohortCount: number;
}): string {
  const modules =
    moduleCount === 0
      ? t("planning.trainings.list.noModule")
      : moduleCount === 1
        ? t("planning.trainings.list.moduleOne")
        : t("planning.trainings.list.moduleMany").replace("{count}", String(moduleCount));
  const hours = plannedHours > 0 ? formatHours(plannedHours) : null;
  const cohorts =
    cohortCount === 0
      ? t("planning.trainings.list.noCohort")
      : cohortCount === 1
        ? t("planning.trainings.list.cohortOne")
        : t("planning.trainings.list.cohortMany").replace("{count}", String(cohortCount));
  return [modules, hours, cohorts].filter(Boolean).join(" · ");
}
