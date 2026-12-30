import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { setTrainingArchived } from "@/features/planning/actions";
import { PageMessages } from "@/features/planning/components/page-messages";
import { listTrainingSummaries, type TrainingSummary } from "@/features/planning/queries";
import { t } from "@/lib/i18n";

const hoursFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// "4 modules · 32 h · 2 groupes": what a training holds, without opening it.
function summaryOf(training: TrainingSummary): string {
  const modules =
    training.moduleCount === 0
      ? t("planning.trainings.list.noModule")
      : training.moduleCount === 1
        ? t("planning.trainings.list.moduleOne")
        : t("planning.trainings.list.moduleMany").replace("{count}", String(training.moduleCount));
  const hours =
    training.plannedHours > 0
      ? t("planning.trainings.list.hours").replace(
          "{hours}",
          hoursFormat.format(training.plannedHours),
        )
      : null;
  const cohorts =
    training.cohortCount === 0
      ? t("planning.trainings.list.noCohort")
      : training.cohortCount === 1
        ? t("planning.trainings.list.cohortOne")
        : t("planning.trainings.list.cohortMany").replace("{count}", String(training.cohortCount));
  return [modules, hours, cohorts].filter(Boolean).join(" · ");
}

// Pressed feedback is instant (no delay on the way in), colour only.
const ROW =
  "relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-muted/60 active:bg-muted active:duration-0";
const CARD = "bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1";

function Initial({ name, muted }: { name: string; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${
        muted ? "bg-muted text-muted-foreground" : "bg-foreground/[0.07] text-foreground"
      }`}
    >
      {name.trim().charAt(0).toLocaleUpperCase("fr-FR")}
    </span>
  );
}

function Name({ training }: { training: TrainingSummary }) {
  return (
    <>
      {training.name}
      {training.code ? (
        <span className="text-muted-foreground ml-2 text-xs font-normal tabular-nums">
          {training.code}
        </span>
      ) : null}
    </>
  );
}

async function TrainingList({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "read");

  const trainings = await listTrainingSummaries(centre.organization.id);
  const canCreate = can(centre, "planning", "create");
  const canUpdate = can(centre, "planning", "update");
  const base = `/${orgSlug}/trainings`;
  const active = (trainings ?? []).filter((tr) => tr.archived_at === null);
  const archived = (trainings ?? []).filter((tr) => tr.archived_at !== null);

  const addButton = canCreate ? (
    <Link href={`${base}/new`} className={buttonVariants()}>
      {t("planning.trainings.actions.add")}
    </Link>
  ) : null;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="grid min-w-0 flex-1 basis-80 gap-1">
          <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
            {t("planning.trainings.list.title")}
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {t("planning.trainings.list.intro")}
          </p>
        </div>
        {active.length > 0 ? addButton : null}
      </header>

      <PageMessages searchParams={await searchParams} />

      {trainings === null ? (
        <FormError error="common.genericError" />
      ) : active.length === 0 ? (
        <div className={`${CARD} grid justify-items-start gap-4 p-6`}>
          <p className="text-muted-foreground">{t("planning.trainings.list.empty")}</p>
          {addButton}
        </div>
      ) : (
        <ul className={`${CARD} divide-foreground/10 divide-y`}>
          {active.map((training) => (
            <li key={training.id} className={ROW}>
              <Initial name={training.name} />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="font-medium [overflow-wrap:anywhere]">
                  {/* The whole row is the link (stretched over it). */}
                  <Link
                    href={`${base}/${training.id}`}
                    className="focus-visible:after:ring-ring/50 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset"
                  >
                    <Name training={training} />
                  </Link>
                </p>
                <p className="text-muted-foreground text-sm">{summaryOf(training)}</p>
              </div>
              {canUpdate ? (
                <form
                  action={setTrainingArchived.bind(null, orgSlug, training.id, true)}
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
            {t("planning.trainings.list.archivedTitle")}
          </h2>
          <ul className={`${CARD} divide-foreground/10 divide-y`}>
            {archived.map((training) => (
              <li key={training.id} className="flex items-center gap-3 px-4 py-3">
                <Initial name={training.name} muted />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <p className="text-muted-foreground font-medium [overflow-wrap:anywhere]">
                    <Name training={training} />
                  </p>
                  <p className="text-muted-foreground text-sm">{summaryOf(training)}</p>
                </div>
                {canUpdate ? (
                  <form action={setTrainingArchived.bind(null, orgSlug, training.id, false)}>
                    <Button type="submit" variant="outline" size="sm">
                      {t("planning.actions.restore")}
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground px-1 text-sm leading-relaxed">
            {t("planning.trainings.list.archivedHint")}
          </p>
        </section>
      ) : null}
    </div>
  );
}

export default function TrainingsPage({ params, searchParams }: PageProps<"/[orgSlug]/trainings">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <TrainingList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
