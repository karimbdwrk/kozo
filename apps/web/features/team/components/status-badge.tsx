import { t } from "@/lib/i18n";

type Status = "invited" | "active" | "suspended";

// Same shape as the badges of "Mon profil": a dot plus a word, never colour alone.
const STYLES: Record<Status, { badge: string; dot: string }> = {
  active: { badge: "bg-emerald-50 text-emerald-800", dot: "bg-emerald-600" },
  invited: { badge: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
  suspended: { badge: "bg-red-50 text-red-700", dot: "bg-red-600" },
};

export function StatusBadge({ status }: { status: Status }) {
  const style = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style.badge}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${style.dot}`} />
      {t(`team.status.${status}`)}
    </span>
  );
}
