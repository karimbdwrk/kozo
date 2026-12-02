import { emptyCreateSessionForm, isIsoDate, type CreateSessionFormValues } from "@kozo/shared";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { SessionForm } from "@/features/planning/components/session-form";
import { createSessions } from "@/features/planning/session-actions";
import { getPlanningSettings, getSessionFormOptions } from "@/features/planning/session-queries";
import { t } from "@/lib/i18n";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Prefill from the calendar: ?date=YYYY-MM-DD&start=HH:MM&end=HH:MM.
// A selection matching a half-day picks that slot; otherwise custom times.
function prefill(
  query: Record<string, string | string[] | undefined>,
  halfDays: {
    morningStart: string;
    morningEnd: string;
    afternoonStart: string;
    afternoonEnd: string;
  },
): CreateSessionFormValues {
  const date = typeof query.date === "string" && isIsoDate(query.date) ? query.date : "";
  const start = typeof query.start === "string" && TIME.test(query.start) ? query.start : "";
  const end = typeof query.end === "string" && TIME.test(query.end) ? query.end : "";
  const values = { ...emptyCreateSessionForm, date };
  if (!start || !end || end <= start) return values;
  if (start === halfDays.morningStart && end === halfDays.morningEnd)
    return { ...values, slot: "morning" };
  if (start === halfDays.afternoonStart && end === halfDays.afternoonEnd) {
    return { ...values, slot: "afternoon" };
  }
  return { ...values, slot: "custom", startTime: start, endTime: end };
}

async function NewSession({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "create");

  const [options, settings] = await Promise.all([
    getSessionFormOptions(centre.organization.id),
    getPlanningSettings(centre.organization.id),
  ]);

  return (
    <>
      <Link href={`/${orgSlug}/planning`} className="text-muted-foreground text-sm hover:underline">
        {t("planning.sessions.back")}
      </Link>
      <h1 className="text-2xl font-semibold">{t("planning.sessions.new.title")}</h1>
      {options.cohorts.length === 0 ? (
        <div className="grid gap-4">
          <p className="text-muted-foreground">{t("planning.sessions.new.noCohort")}</p>
          <div>
            <Link href={`/${orgSlug}/cohorts/new`} className={buttonVariants()}>
              {t("planning.cohorts.actions.add")}
            </Link>
          </div>
        </div>
      ) : (
        <SessionForm
          mode="create"
          action={createSessions.bind(null, orgSlug)}
          options={options}
          halfDays={settings.halfDays}
          defaultValues={prefill(await searchParams, settings.halfDays)}
          submitLabel="planning.sessions.actions.create"
        />
      )}
    </>
  );
}

export default function NewSessionPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/planning/new">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <NewSession params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
