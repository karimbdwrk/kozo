import Link from "next/link";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { setCohortArchived } from "@/features/planning/actions";
import { formatPeriod, PageMessages } from "@/features/planning/components/page-messages";
import { listCohorts } from "@/features/planning/queries";
import { t } from "@/lib/i18n";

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

  const cohorts = await listCohorts(centre.organization.id);
  const canCreate = can(centre, "planning", "create");
  const canUpdate = can(centre, "planning", "update");
  const base = `/${orgSlug}/cohorts`;

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold">{t("planning.cohorts.list.title")}</h1>
      <p className="text-muted-foreground max-w-2xl">{t("planning.cohorts.list.intro")}</p>
      <PageMessages searchParams={await searchParams} />
      {canCreate ? (
        <div>
          <Link href={`${base}/new`} className={buttonVariants()}>
            {t("planning.cohorts.actions.add")}
          </Link>
        </div>
      ) : null}
      {cohorts === null ? (
        <FormError error="common.genericError" />
      ) : cohorts.length === 0 ? (
        <p className="text-muted-foreground">{t("planning.cohorts.list.empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {cohorts.map((cohort) => {
            const archived = cohort.archived_at !== null;
            const period = formatPeriod(cohort.starts_on, cohort.ends_on);
            return (
              <li
                key={cohort.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4"
              >
                <div className="grid gap-1">
                  <p className="font-medium">
                    {archived ? (
                      cohort.name
                    ) : (
                      <Link href={`${base}/${cohort.id}`} className="hover:underline">
                        {cohort.name}
                      </Link>
                    )}
                    {archived ? (
                      <span className="text-muted-foreground ml-2 text-sm font-normal">
                        {t("planning.list.archivedBadge")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {[cohort.training_name, period].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex gap-2">
                  {archived ? null : (
                    <Link
                      href={`${base}/${cohort.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {canUpdate ? t("planning.actions.open") : t("planning.actions.view")}
                    </Link>
                  )}
                  {canUpdate ? (
                    <form action={setCohortArchived.bind(null, orgSlug, cohort.id, !archived)}>
                      <Button type="submit" variant="ghost" size="sm">
                        {archived ? t("planning.actions.restore") : t("planning.actions.archive")}
                      </Button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function CohortsPage({ params, searchParams }: PageProps<"/[orgSlug]/cohorts">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <CohortList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
