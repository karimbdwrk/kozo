import Link from "next/link";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { setTrainingArchived } from "@/features/planning/actions";
import { PageMessages } from "@/features/planning/components/page-messages";
import { listTrainings } from "@/features/planning/queries";
import { t } from "@/lib/i18n";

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

  const trainings = await listTrainings(centre.organization.id);
  const canCreate = can(centre, "planning", "create");
  const canUpdate = can(centre, "planning", "update");
  const base = `/${orgSlug}/trainings`;

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold">{t("planning.trainings.list.title")}</h1>
      <p className="text-muted-foreground max-w-2xl">{t("planning.trainings.list.intro")}</p>
      <PageMessages searchParams={await searchParams} />
      {canCreate ? (
        <div>
          <Link href={`${base}/new`} className={buttonVariants()}>
            {t("planning.trainings.actions.add")}
          </Link>
        </div>
      ) : null}
      {trainings === null ? (
        <FormError error="common.genericError" />
      ) : trainings.length === 0 ? (
        <p className="text-muted-foreground">{t("planning.trainings.list.empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {trainings.map((training) => {
            const archived = training.archived_at !== null;
            return (
              <li
                key={training.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4"
              >
                <div className="grid gap-1">
                  <p className="font-medium">
                    {archived ? (
                      training.name
                    ) : (
                      <Link href={`${base}/${training.id}`} className="hover:underline">
                        {training.name}
                      </Link>
                    )}
                    {training.code ? (
                      <span className="text-muted-foreground ml-2 text-sm font-normal">
                        {training.code}
                      </span>
                    ) : null}
                    {archived ? (
                      <span className="text-muted-foreground ml-2 text-sm font-normal">
                        {t("planning.list.archivedBadge")}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex gap-2">
                  {archived ? null : (
                    <Link
                      href={`${base}/${training.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {canUpdate ? t("planning.actions.open") : t("planning.actions.view")}
                    </Link>
                  )}
                  {canUpdate ? (
                    <form action={setTrainingArchived.bind(null, orgSlug, training.id, !archived)}>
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

export default function TrainingsPage({ params, searchParams }: PageProps<"/[orgSlug]/trainings">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <TrainingList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
