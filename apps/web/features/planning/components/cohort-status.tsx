import { t, type MessageKey } from "@/lib/i18n";

import type { CohortStatus } from "../cohort-dates";

const LABEL: Record<CohortStatus, MessageKey> = {
  ongoing: "planning.cohorts.status.ongoing",
  upcoming: "planning.cohorts.status.upcoming",
  finished: "planning.cohorts.status.finished",
};

const TONE: Record<CohortStatus, string> = {
  ongoing: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  upcoming: "bg-foreground/[0.07] text-foreground",
  finished: "bg-muted text-muted-foreground",
};

export function CohortStatusBadge({ status }: { status: CohortStatus | null }) {
  if (!status) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONE[status]}`}
    >
      {t(LABEL[status])}
    </span>
  );
}
