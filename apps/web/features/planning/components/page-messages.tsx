import { Alert, AlertDescription } from "@/components/ui/alert";
import { FormError } from "@/features/auth/components/form-error";
import { t } from "@/lib/i18n";

type SearchParams = Record<string, string | string[] | undefined>;

const NOTICES: Record<string, string> = {
  saved: "planning.notices.saved",
  moduleAdded: "planning.notices.moduleAdded",
  enrolled: "planning.notices.enrolled",
  created: "planning.sessions.notices.created",
  createdMany: "planning.sessions.notices.createdMany",
  updated: "planning.sessions.notices.updated",
  cancelled: "planning.sessions.notices.cancelled",
  restored: "planning.sessions.notices.restored",
};

const ERRORS: Record<string, string> = {
  forbidden: "common.forbidden",
  nameTaken: "planning.errors.restoreNameTaken",
  generic: "common.genericError",
  restoreConflict: "planning.sessions.errors.restoreConflict",
};

// Success / error banners driven by ?notice= and ?error= after a redirect.
// Only known codes are shown: the URL never carries free text.
export function PageMessages({ searchParams }: { searchParams: SearchParams }) {
  const notice = typeof searchParams.notice === "string" ? NOTICES[searchParams.notice] : undefined;
  const error =
    typeof searchParams.error === "string" ? (ERRORS[searchParams.error] ?? null) : null;
  return (
    <>
      {notice ? (
        <Alert role="status">
          <AlertDescription>{t(notice)}</AlertDescription>
        </Alert>
      ) : null}
      <FormError error={error} />
    </>
  );
}

const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

// A calendar date (YYYY-MM-DD, no time zone) in French: "2 mars 2027".
export function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number) as [number, number, number];
  return dayFormat.format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatPeriod(startsOn: string | null, endsOn: string | null): string | null {
  if (startsOn && endsOn) {
    return t("planning.cohorts.list.period")
      .replace("{start}", formatDay(startsOn))
      .replace("{end}", formatDay(endsOn));
  }
  if (startsOn) return t("planning.cohorts.list.from").replace("{start}", formatDay(startsOn));
  if (endsOn) return t("planning.cohorts.list.until").replace("{end}", formatDay(endsOn));
  return null;
}
