import { emptyTrainingModuleForm } from "@kozo/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { createModule, setModuleArchived, updateTraining } from "@/features/planning/actions";
import { ModuleForm } from "@/features/planning/components/module-form";
import { formatPeriod, PageMessages } from "@/features/planning/components/page-messages";
import { TrainingForm } from "@/features/planning/components/training-form";
import {
  getTraining,
  listCohorts,
  listModules,
  toTrainingFormValues,
  type TrainingModule,
} from "@/features/planning/queries";
import { t } from "@/lib/i18n";

function formatHours(hours: number): string {
  return t("planning.modules.list.hours").replace(
    "{hours}",
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(hours),
  );
}

function ModuleRow({
  module,
  orgSlug,
  canUpdate,
}: {
  module: TrainingModule;
  orgSlug: string;
  canUpdate: boolean;
}) {
  const archived = module.archived_at !== null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-3">
      <p>
        <span className="font-medium">{module.name}</span>
        {module.planned_hours !== null ? (
          <span className="text-muted-foreground ml-2 text-sm">
            {formatHours(module.planned_hours)}
          </span>
        ) : null}
        {archived ? (
          <span className="text-muted-foreground ml-2 text-sm">
            {t("planning.list.archivedBadge")}
          </span>
        ) : null}
      </p>
      {canUpdate ? (
        <div className="flex gap-2">
          {archived ? null : (
            <Link
              href={`/${orgSlug}/trainings/${module.training_id}/modules/${module.id}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("planning.actions.edit")}
            </Link>
          )}
          <form
            action={setModuleArchived.bind(null, orgSlug, module.training_id, module.id, !archived)}
          >
            <Button type="submit" variant="ghost" size="sm">
              {archived ? t("planning.actions.restore") : t("planning.actions.archive")}
            </Button>
          </form>
        </div>
      ) : null}
    </li>
  );
}

async function TrainingDetail({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; trainingId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug, trainingId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "read");

  if (!z.uuid().safeParse(trainingId).success) notFound();
  const training = await getTraining(centre.organization.id, trainingId);
  if (!training || training.archived_at !== null) notFound();

  const [modules, cohorts] = await Promise.all([
    listModules(centre.organization.id, training.id),
    listCohorts(centre.organization.id, { trainingId: training.id }),
  ]);
  const canCreate = can(centre, "planning", "create");
  const canUpdate = can(centre, "planning", "update");
  const totalHours = (modules ?? [])
    .filter((m) => m.archived_at === null && m.planned_hours !== null)
    .reduce((sum, m) => sum + (m.planned_hours ?? 0), 0);

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <Link
          href={`/${orgSlug}/trainings`}
          className="text-muted-foreground text-sm hover:underline"
        >
          {t("planning.trainings.back")}
        </Link>
        <h1 className="text-2xl font-semibold">{training.name}</h1>
      </div>
      <PageMessages searchParams={await searchParams} />

      <section className="grid gap-4" aria-labelledby="modules-title">
        <div className="grid gap-1">
          <h2 id="modules-title" className="text-lg font-semibold">
            {t("planning.modules.title")}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t("planning.modules.intro")}
            {totalHours > 0
              ? ` ${t("planning.modules.total").replace("{hours}", formatHours(totalHours))}`
              : ""}
          </p>
        </div>
        {modules === null ? (
          <FormError error="common.genericError" />
        ) : modules.length === 0 ? (
          <p className="text-muted-foreground">{t("planning.modules.empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {modules.map((module) => (
              <ModuleRow key={module.id} module={module} orgSlug={orgSlug} canUpdate={canUpdate} />
            ))}
          </ul>
        )}
        {canCreate ? (
          <div className="grid gap-2 rounded-lg border border-dashed p-4">
            <h3 className="font-medium">{t("planning.modules.addTitle")}</h3>
            <ModuleForm
              // A new key after each addition resets the inline form.
              key={modules?.length ?? 0}
              action={createModule.bind(null, orgSlug, training.id)}
              defaultValues={emptyTrainingModuleForm}
              submitLabel="planning.modules.actions.add"
              inline
            />
          </div>
        ) : null}
      </section>

      <section className="grid gap-4" aria-labelledby="cohorts-title">
        <h2 id="cohorts-title" className="text-lg font-semibold">
          {t("planning.trainings.cohortsTitle")}
        </h2>
        {cohorts === null ? (
          <FormError error="common.genericError" />
        ) : cohorts.length === 0 ? (
          <p className="text-muted-foreground">{t("planning.trainings.noCohort")}</p>
        ) : (
          <ul className="grid gap-2">
            {cohorts.map((cohort) => (
              <li key={cohort.id} className="rounded-lg border p-3">
                <Link
                  href={`/${orgSlug}/cohorts/${cohort.id}`}
                  className="font-medium hover:underline"
                >
                  {cohort.name}
                </Link>
                {formatPeriod(cohort.starts_on, cohort.ends_on) ? (
                  <span className="text-muted-foreground ml-2 text-sm">
                    {formatPeriod(cohort.starts_on, cohort.ends_on)}
                  </span>
                ) : null}
                {cohort.archived_at !== null ? (
                  <span className="text-muted-foreground ml-2 text-sm">
                    {t("planning.list.archivedBadge")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canCreate ? (
          <div>
            <Link
              href={`/${orgSlug}/cohorts/new?trainingId=${training.id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("planning.cohorts.actions.add")}
            </Link>
          </div>
        ) : null}
      </section>

      {canUpdate ? (
        <section className="grid gap-4" aria-labelledby="details-title">
          <h2 id="details-title" className="text-lg font-semibold">
            {t("planning.trainings.detailsTitle")}
          </h2>
          <TrainingForm
            action={updateTraining.bind(null, orgSlug, training.id)}
            defaultValues={toTrainingFormValues(training)}
            submitLabel="planning.actions.save"
          />
        </section>
      ) : training.description ? (
        <p className="max-w-2xl whitespace-pre-line">{training.description}</p>
      ) : null}
    </div>
  );
}

export default function TrainingPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/trainings/[trainingId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <TrainingDetail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
