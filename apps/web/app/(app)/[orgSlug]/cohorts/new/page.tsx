import { emptyCohortForm } from "@kozo/shared";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";

import { buttonVariants } from "@/components/ui/button";
import { listCampuses } from "@/features/campuses/queries";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { createCohort } from "@/features/planning/actions";
import { CohortForm } from "@/features/planning/components/cohort-form";
import { listTrainings } from "@/features/planning/queries";
import { t } from "@/lib/i18n";

async function NewCohort({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "create");

  const [trainings, campuses] = await Promise.all([
    listTrainings(centre.organization.id),
    listCampuses(centre.organization.id),
  ]);
  const activeTrainings = (trainings ?? []).filter((tr) => tr.archived_at === null);
  const activeCampuses = (campuses ?? []).filter((c) => c.archived_at === null);

  // Coming from a training page: preselect it.
  const { trainingId } = await searchParams;
  const preselected =
    typeof trainingId === "string" &&
    z.uuid().safeParse(trainingId).success &&
    activeTrainings.some((tr) => tr.id === trainingId)
      ? trainingId
      : "";

  return (
    <>
      <Link href={`/${orgSlug}/cohorts`} className="text-muted-foreground text-sm hover:underline">
        {t("planning.cohorts.back")}
      </Link>
      <h1 className="text-2xl font-semibold">{t("planning.cohorts.new.title")}</h1>
      {activeTrainings.length === 0 ? (
        <div className="grid gap-4">
          <p className="text-muted-foreground">{t("planning.cohorts.new.noTraining")}</p>
          <div>
            <Link href={`/${orgSlug}/trainings/new`} className={buttonVariants()}>
              {t("planning.trainings.actions.add")}
            </Link>
          </div>
        </div>
      ) : (
        <CohortForm
          action={createCohort.bind(null, orgSlug)}
          defaultValues={{ ...emptyCohortForm, trainingId: preselected }}
          submitLabel="planning.cohorts.actions.create"
          trainings={activeTrainings.map(({ id, name }) => ({ id, name }))}
          campuses={activeCampuses.map(({ id, name }) => ({ id, name }))}
        />
      )}
    </>
  );
}

export default function NewCohortPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/cohorts/new">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <NewCohort params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
