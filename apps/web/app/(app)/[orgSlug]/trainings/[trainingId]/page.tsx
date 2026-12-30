import { emptyTrainingModuleForm } from "@kozo/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { z } from "zod";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { createModule, setModuleArchived, updateTraining } from "@/features/planning/actions";
import { ModuleForm } from "@/features/planning/components/module-form";
import { formatPeriod, PageMessages } from "@/features/planning/components/page-messages";
import { TrainingForm } from "@/features/planning/components/training-form";
import { formatHours, summarizeTraining } from "@/features/planning/components/training-summary";
import {
  getTraining,
  listCohorts,
  listModules,
  toTrainingFormValues,
  type CohortWithTraining,
  type TrainingModule,
} from "@/features/planning/queries";
import { t } from "@/lib/i18n";

// Same row and card language as the trainings list: pressed feedback is
// instant (no delay on the way in), colour only.
const ROW =
  "relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-muted/60 active:bg-muted active:duration-0";
const STATIC_ROW = "flex items-center gap-3 px-4 py-3";
const CARD = "bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1";
// The link covers the whole row; other controls sit above it (relative z-10).
const STRETCHED =
  "focus-visible:after:ring-ring/50 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset";

function Section({
  id,
  title,
  hint,
  action,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1">
        <div className="grid min-w-0 flex-1 basis-64 gap-0.5">
          <h2 id={id} className="text-lg leading-snug font-semibold tracking-[-0.01em]">
            {title}
          </h2>
          {hint ? <p className="text-muted-foreground text-sm leading-relaxed">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// The module's place in the training, as the trainer would say it: 1, 2, 3…
function Step({ value, muted }: { value: number | null; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
        muted ? "bg-muted text-muted-foreground" : "bg-foreground/[0.07] text-foreground"
      }`}
    >
      {value ?? "–"}
    </span>
  );
}

function ModuleHours({ module }: { module: TrainingModule }) {
  return module.planned_hours !== null ? (
    <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
      {formatHours(module.planned_hours)}
    </span>
  ) : null;
}

function ModuleList({
  modules,
  orgSlug,
  trainingId,
  canCreate,
  canUpdate,
}: {
  modules: TrainingModule[];
  orgSlug: string;
  trainingId: string;
  canCreate: boolean;
  canUpdate: boolean;
}) {
  const base = `/${orgSlug}/trainings/${trainingId}/modules`;
  return (
    <div className={CARD}>
      {modules.length === 0 ? (
        <p className="text-muted-foreground px-4 py-4 text-sm">{t("planning.modules.empty")}</p>
      ) : (
        <ol className="divide-foreground/10 divide-y">
          {modules.map((module, index) => (
            <li key={module.id} className={canUpdate ? ROW : STATIC_ROW}>
              <Step value={index + 1} />
              <p className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                {canUpdate ? (
                  <Link href={`${base}/${module.id}`} className={STRETCHED}>
                    {module.name}
                  </Link>
                ) : (
                  module.name
                )}
              </p>
              <ModuleHours module={module} />
              {canUpdate ? (
                <>
                  <form
                    action={setModuleArchived.bind(null, orgSlug, trainingId, module.id, true)}
                    className="relative z-10"
                  >
                    <Button
                      type="submit"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground"
                    >
                      {t("planning.actions.archive")}
                    </Button>
                  </form>
                  <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
                </>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {canCreate ? (
        <div className="bg-muted/40 border-foreground/10 grid gap-3 border-t px-4 py-4">
          <h3 className="text-sm font-medium">{t("planning.modules.addTitle")}</h3>
          <ModuleForm
            // A new key after each addition resets the inline form.
            key={modules.length}
            action={createModule.bind(null, orgSlug, trainingId)}
            defaultValues={emptyTrainingModuleForm}
            submitLabel="planning.modules.actions.add"
            inline
          />
        </div>
      ) : null}
    </div>
  );
}

function ArchivedModules({
  modules,
  orgSlug,
  trainingId,
  canUpdate,
}: {
  modules: TrainingModule[];
  orgSlug: string;
  trainingId: string;
  canUpdate: boolean;
}) {
  return (
    <div className="grid gap-2">
      <h3 className="text-muted-foreground px-1 text-sm font-medium">
        {t("planning.modules.archivedTitle")}
      </h3>
      <ul className={`${CARD} divide-foreground/10 divide-y`}>
        {modules.map((module) => (
          <li key={module.id} className={STATIC_ROW}>
            <Step value={null} muted />
            <p className="text-muted-foreground min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
              {module.name}
            </p>
            <ModuleHours module={module} />
            {canUpdate ? (
              <form action={setModuleArchived.bind(null, orgSlug, trainingId, module.id, false)}>
                <Button type="submit" variant="outline" size="sm">
                  {t("planning.actions.restore")}
                </Button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CohortList({ cohorts, orgSlug }: { cohorts: CohortWithTraining[]; orgSlug: string }) {
  return (
    <ul className={`${CARD} divide-foreground/10 divide-y`}>
      {cohorts.map((cohort) => {
        const archived = cohort.archived_at !== null;
        const period = formatPeriod(cohort.starts_on, cohort.ends_on);
        return (
          <li key={cohort.id} className={ROW}>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p
                className={`font-medium [overflow-wrap:anywhere] ${
                  archived ? "text-muted-foreground" : ""
                }`}
              >
                <Link href={`/${orgSlug}/cohorts/${cohort.id}`} className={STRETCHED}>
                  {cohort.name}
                </Link>
                {archived ? (
                  <span className="bg-muted text-muted-foreground ml-2 rounded-md px-1.5 py-0.5 text-xs font-normal">
                    {t("planning.list.archivedBadge")}
                  </span>
                ) : null}
              </p>
              <p className="text-muted-foreground text-sm">
                {period ?? t("planning.trainings.cohortNoPeriod")}
              </p>
            </div>
            <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
          </li>
        );
      })}
    </ul>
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
  const activeModules = (modules ?? []).filter((m) => m.archived_at === null);
  const archivedModules = (modules ?? []).filter((m) => m.archived_at !== null);
  const plannedHours = activeModules.reduce((sum, m) => sum + (m.planned_hours ?? 0), 0);
  const summary =
    modules !== null && cohorts !== null
      ? summarizeTraining({
          moduleCount: activeModules.length,
          plannedHours,
          cohortCount: cohorts.filter((c) => c.archived_at === null).length,
        })
      : null;

  return (
    <div className="grid gap-10">
      <header className="grid gap-3">
        <Link
          href={`/${orgSlug}/trainings`}
          className="text-muted-foreground hover:text-foreground -ml-1 inline-flex w-fit items-center gap-0.5 rounded-md py-1 pr-2 text-sm transition-colors duration-150"
        >
          <ChevronLeft aria-hidden className="size-4" />
          {t("planning.trainings.backShort")}
        </Link>
        <div className="grid gap-1">
          <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-3xl">
            {training.name}
            {training.code ? (
              <span className="text-muted-foreground ml-3 align-middle text-sm font-normal tracking-normal tabular-nums">
                {training.code}
              </span>
            ) : null}
          </h1>
          {summary ? <p className="text-muted-foreground text-sm">{summary}</p> : null}
        </div>
        {!canUpdate && training.description ? (
          <p className="max-w-2xl leading-relaxed whitespace-pre-line">{training.description}</p>
        ) : null}
      </header>

      <PageMessages searchParams={await searchParams} />

      <Section
        id="modules-title"
        title={t("planning.modules.title")}
        hint={t("planning.modules.intro")}
      >
        {modules === null ? (
          <FormError error="common.genericError" />
        ) : (
          <>
            <ModuleList
              modules={activeModules}
              orgSlug={orgSlug}
              trainingId={training.id}
              canCreate={canCreate}
              canUpdate={canUpdate}
            />
            {archivedModules.length > 0 ? (
              <ArchivedModules
                modules={archivedModules}
                orgSlug={orgSlug}
                trainingId={training.id}
                canUpdate={canUpdate}
              />
            ) : null}
          </>
        )}
      </Section>

      <Section
        id="cohorts-title"
        title={t("planning.trainings.cohortsTitle")}
        action={
          canCreate ? (
            <Link
              href={`/${orgSlug}/cohorts/new?trainingId=${training.id}`}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              {t("planning.cohorts.actions.add")}
            </Link>
          ) : null
        }
      >
        {cohorts === null ? (
          <FormError error="common.genericError" />
        ) : cohorts.length === 0 ? (
          <p className={`${CARD} text-muted-foreground px-4 py-4 text-sm`}>
            {t("planning.trainings.noCohort")}
          </p>
        ) : (
          <CohortList cohorts={cohorts} orgSlug={orgSlug} />
        )}
      </Section>

      {canUpdate ? (
        <Section id="details-title" title={t("planning.trainings.detailsTitle")}>
          <div className={`${CARD} p-4 sm:p-5`}>
            <TrainingForm
              action={updateTraining.bind(null, orgSlug, training.id)}
              defaultValues={toTrainingFormValues(training)}
              submitLabel="planning.actions.save"
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}

export default function TrainingPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/trainings/[trainingId]">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <TrainingDetail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
