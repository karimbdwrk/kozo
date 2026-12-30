import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { setCohortArchived } from "@/features/planning/actions";
import { cohortStatus, parisToday } from "@/features/planning/cohort-dates";
import { CohortStatusBadge } from "@/features/planning/components/cohort-status";
import {
  CARD,
  CARD_LIST,
  firstLetter,
  Initial,
  PAGE_TITLE,
  ROW,
  STATIC_ROW,
  STRETCHED,
} from "@/features/planning/components/list-ui";
import { formatPeriod, PageMessages } from "@/features/planning/components/page-messages";
import { listCohortSummaries, type CohortSummary } from "@/features/planning/queries";
import { t } from "@/lib/i18n";

function learners(count: number): string {
  if (count === 0) return t("planning.cohorts.list.noLearner");
  if (count === 1) return t("planning.cohorts.list.learnerOne");
  return t("planning.cohorts.list.learnerMany").replace("{count}", String(count));
}

// "Bureautique · du 11 janvier 2027 au 26 février 2027 · 12 apprenants"
function summaryOf(cohort: CohortSummary): string {
  return [
    cohort.training_name,
    formatPeriod(cohort.starts_on, cohort.ends_on),
    learners(cohort.learnerCount),
  ]
    .filter(Boolean)
    .join(" · ");
}

async function CohortList({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "read");

  const cohorts = await listCohortSummaries(centre.organization.id);
  const canCreate = can(centre, "planning", "create");
  const canUpdate = can(centre, "planning", "update");
  const base = `/${orgSlug}/cohorts`;
  const today = parisToday();
  const active = (cohorts ?? []).filter((c) => c.archived_at === null);
  const archived = (cohorts ?? []).filter((c) => c.archived_at !== null);

  const addButton = canCreate ? (
    <Link href={`${base}/new`} className={buttonVariants()}>
      {t("planning.cohorts.actions.add")}
    </Link>
  ) : null;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="grid min-w-0 flex-1 basis-80 gap-1">
          <h1 className={PAGE_TITLE}>{t("planning.cohorts.list.title")}</h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {t("planning.cohorts.list.intro")}
          </p>
        </div>
        {active.length > 0 ? addButton : null}
      </header>

      <PageMessages searchParams={await searchParams} />

      {cohorts === null ? (
        <FormError error="common.genericError" />
      ) : active.length === 0 ? (
        <div className={`${CARD} grid justify-items-start gap-4 p-6`}>
          <p className="text-muted-foreground">{t("planning.cohorts.list.empty")}</p>
          {addButton}
        </div>
      ) : (
        <ul className={CARD_LIST}>
          {active.map((cohort) => (
            <li key={cohort.id} className={ROW}>
              <Initial text={firstLetter(cohort.name)} />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <Link
                    href={`${base}/${cohort.id}`}
                    className={`${STRETCHED} [overflow-wrap:anywhere]`}
                  >
                    {cohort.name}
                  </Link>
                  <CohortStatusBadge
                    status={cohortStatus(cohort.starts_on, cohort.ends_on, today)}
                  />
                </p>
                <p className="text-muted-foreground text-sm">{summaryOf(cohort)}</p>
              </div>
              {canUpdate ? (
                <form
                  action={setCohortArchived.bind(null, orgSlug, cohort.id, true)}
                  className="relative z-10"
                >
                  <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
                    {t("planning.actions.archive")}
                  </Button>
                </form>
              ) : null}
              <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 ? (
        <section aria-labelledby="archived-title" className="grid gap-2">
          <h2 id="archived-title" className="text-muted-foreground px-1 text-sm font-medium">
            {t("planning.cohorts.list.archivedTitle")}
          </h2>
          <ul className={CARD_LIST}>
            {archived.map((cohort) => (
              <li key={cohort.id} className={STATIC_ROW}>
                <Initial text={firstLetter(cohort.name)} muted />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <p className="text-muted-foreground font-medium [overflow-wrap:anywhere]">
                    {cohort.name}
                  </p>
                  <p className="text-muted-foreground text-sm">{summaryOf(cohort)}</p>
                </div>
                {canUpdate ? (
                  <form action={setCohortArchived.bind(null, orgSlug, cohort.id, false)}>
                    <Button type="submit" variant="outline" size="sm">
                      {t("planning.actions.restore")}
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground px-1 text-sm leading-relaxed">
            {t("planning.cohorts.list.archivedHint")}
          </p>
        </section>
      ) : null}
    </div>
  );
}

export default function CohortsPage({ params, searchParams }: PageProps<"/[orgSlug]/cohorts">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <CohortList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
