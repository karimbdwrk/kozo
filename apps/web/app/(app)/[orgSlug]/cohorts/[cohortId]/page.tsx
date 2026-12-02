import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { listCampuses } from "@/features/campuses/queries";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { enrolLearner, unenrolLearner, updateCohort } from "@/features/planning/actions";
import { CohortForm } from "@/features/planning/components/cohort-form";
import { EnrolLearnerForm } from "@/features/planning/components/enrol-learner-form";
import { formatPeriod, PageMessages } from "@/features/planning/components/page-messages";
import {
  getCohort,
  learnerLabel,
  listEnrolableLearners,
  listEnrolledLearners,
  toCohortDetailsFormValues,
} from "@/features/planning/queries";
import { t } from "@/lib/i18n";

async function CohortDetail({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; cohortId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug, cohortId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "read");

  if (!z.uuid().safeParse(cohortId).success) notFound();
  const cohort = await getCohort(centre.organization.id, cohortId);
  if (!cohort || cohort.archived_at !== null) notFound();

  const canCreate = can(centre, "planning", "create");
  const canUpdate = can(centre, "planning", "update");
  const canDelete = can(centre, "planning", "delete");

  const enrolled = await listEnrolledLearners(centre.organization.id, cohort.id);
  const [enrolable, campuses] = await Promise.all([
    canCreate
      ? listEnrolableLearners(
          centre.organization.id,
          new Set((enrolled ?? []).map((l) => l.membershipId)),
        )
      : Promise.resolve([]),
    canUpdate ? listCampuses(centre.organization.id) : Promise.resolve([]),
  ]);
  const period = formatPeriod(cohort.starts_on, cohort.ends_on);

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <Link
          href={`/${orgSlug}/cohorts`}
          className="text-muted-foreground text-sm hover:underline"
        >
          {t("planning.cohorts.back")}
        </Link>
        <h1 className="text-2xl font-semibold">{cohort.name}</h1>
        <p className="text-muted-foreground">
          <Link href={`/${orgSlug}/trainings/${cohort.training_id}`} className="hover:underline">
            {cohort.training_name}
          </Link>
          {period ? ` · ${period}` : ""}
        </p>
      </div>
      <PageMessages searchParams={await searchParams} />

      <section className="grid gap-4" aria-labelledby="learners-title">
        <h2 id="learners-title" className="text-lg font-semibold">
          {t("planning.enrolments.title").replace("{count}", String(enrolled?.length ?? 0))}
        </h2>
        {enrolled === null ? (
          <FormError error="common.genericError" />
        ) : enrolled.length === 0 ? (
          <p className="text-muted-foreground">{t("planning.enrolments.empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {enrolled.map((learner) => (
              <li
                key={learner.enrolmentId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-3"
              >
                <span>{learnerLabel(learner)}</span>
                {canDelete ? (
                  <form action={unenrolLearner.bind(null, orgSlug, cohort.id, learner.enrolmentId)}>
                    <Button type="submit" variant="ghost" size="sm">
                      {t("planning.enrolments.actions.remove")}
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canCreate ? (
          <div className="grid gap-2 rounded-lg border border-dashed p-4">
            <h3 className="font-medium">{t("planning.enrolments.addTitle")}</h3>
            {enrolable.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {t("planning.enrolments.noneAvailable")}{" "}
                {can(centre, "team", "create") ? (
                  <Link href={`/${orgSlug}/team/invite`} className="underline">
                    {t("planning.enrolments.inviteLink")}
                  </Link>
                ) : null}
              </p>
            ) : (
              <EnrolLearnerForm
                key={enrolled?.length ?? 0}
                action={enrolLearner.bind(null, orgSlug, cohort.id)}
                learners={enrolable}
              />
            )}
          </div>
        ) : null}
      </section>

      {canUpdate ? (
        <section className="grid gap-4" aria-labelledby="details-title">
          <h2 id="details-title" className="text-lg font-semibold">
            {t("planning.cohorts.detailsTitle")}
          </h2>
          <CohortForm
            action={updateCohort.bind(null, orgSlug, cohort.id)}
            defaultValues={{ ...toCohortDetailsFormValues(cohort), trainingId: cohort.training_id }}
            submitLabel="planning.actions.save"
            trainings={{ fixedName: cohort.training_name }}
            campuses={(campuses ?? [])
              .filter((c) => c.archived_at === null || c.id === cohort.default_campus_id)
              .map(({ id, name }) => ({ id, name }))}
          />
        </section>
      ) : null}
    </div>
  );
}

export default function CohortPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/cohorts/[cohortId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <CohortDetail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
