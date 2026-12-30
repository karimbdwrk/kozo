import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { listCampuses } from "@/features/campuses/queries";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { enrolLearner, unenrolLearner, updateCohort } from "@/features/planning/actions";
import { cohortStatus, parisToday } from "@/features/planning/cohort-dates";
import { CohortForm } from "@/features/planning/components/cohort-form";
import { CohortStatusBadge } from "@/features/planning/components/cohort-status";
import { EnrolLearnerForm } from "@/features/planning/components/enrol-learner-form";
import {
  BackLink,
  CARD,
  CARD_FOOTER,
  Initial,
  PAGE_TITLE,
  Section,
  STATIC_ROW,
} from "@/features/planning/components/list-ui";
import { formatPeriod, PageMessages } from "@/features/planning/components/page-messages";
import {
  getCohort,
  listEnrolableLearners,
  listEnrolledLearners,
  toCohortDetailsFormValues,
  type EnrolledLearner,
} from "@/features/planning/queries";
import { t } from "@/lib/i18n";

function fullName(learner: EnrolledLearner): string {
  return [learner.firstName, learner.lastName].filter(Boolean).join(" ").trim();
}

function initialsOf(learner: EnrolledLearner): string {
  const letters = [learner.firstName, learner.lastName]
    .map((part) => part?.trim().charAt(0) ?? "")
    .join("");
  return (letters || learner.email?.charAt(0) || "·").toLocaleUpperCase("fr-FR");
}

function LearnerRow({
  learner,
  removeAction,
}: {
  learner: EnrolledLearner;
  removeAction: (() => Promise<void>) | null;
}) {
  const name = fullName(learner);
  return (
    <li className={STATIC_ROW}>
      <Initial text={initialsOf(learner)} round />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="font-medium [overflow-wrap:anywhere]">{name || learner.email || "—"}</p>
        {name && learner.email ? (
          <p className="text-muted-foreground truncate text-sm">{learner.email}</p>
        ) : null}
      </div>
      {removeAction ? (
        <form action={removeAction}>
          <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
            {t("planning.enrolments.actions.removeShort")}
            <span className="sr-only"> {name || learner.email}</span>
          </Button>
        </form>
      ) : null}
    </li>
  );
}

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
  const status = cohortStatus(cohort.starts_on, cohort.ends_on, parisToday());

  return (
    <div className="grid gap-10">
      <header className="grid gap-3">
        <BackLink href={`/${orgSlug}/cohorts`}>{t("planning.cohorts.backShort")}</BackLink>
        <div className="grid gap-1.5">
          <h1 className={PAGE_TITLE}>{cohort.name}</h1>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Link
              href={`/${orgSlug}/trainings/${cohort.training_id}`}
              className="text-foreground font-medium underline-offset-4 hover:underline"
            >
              {cohort.training_name}
            </Link>
            {period ? (
              <>
                <span aria-hidden>·</span>
                <span>{period}</span>
              </>
            ) : null}
            <CohortStatusBadge status={status} />
          </p>
        </div>
      </header>

      <PageMessages searchParams={await searchParams} />

      <Section
        id="learners-title"
        title={
          <>
            {t("planning.enrolments.titleShort")}
            {enrolled && enrolled.length > 0 ? (
              <span className="text-muted-foreground ml-2 font-normal tabular-nums">
                {enrolled.length}
              </span>
            ) : null}
          </>
        }
      >
        {enrolled === null ? (
          <FormError error="common.genericError" />
        ) : (
          <div className={CARD}>
            {enrolled.length === 0 ? (
              <p className="text-muted-foreground px-4 py-4 text-sm">
                {t("planning.enrolments.empty")}
              </p>
            ) : (
              <ul className="divide-foreground/10 divide-y">
                {enrolled.map((learner) => (
                  <LearnerRow
                    key={learner.enrolmentId}
                    learner={learner}
                    removeAction={
                      canDelete
                        ? unenrolLearner.bind(null, orgSlug, cohort.id, learner.enrolmentId)
                        : null
                    }
                  />
                ))}
              </ul>
            )}
            {canCreate ? (
              <div className={CARD_FOOTER}>
                <h3 className="text-sm font-medium">{t("planning.enrolments.addTitle")}</h3>
                {enrolable.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    {t("planning.enrolments.noneAvailable")}{" "}
                    {can(centre, "team", "create") ? (
                      <Link
                        href={`/${orgSlug}/team/invite`}
                        className="text-foreground font-medium underline underline-offset-4"
                      >
                        {t("planning.enrolments.inviteLink")}
                      </Link>
                    ) : null}
                  </p>
                ) : (
                  <EnrolLearnerForm
                    key={enrolled.length}
                    action={enrolLearner.bind(null, orgSlug, cohort.id)}
                    learners={enrolable}
                  />
                )}
              </div>
            ) : null}
          </div>
        )}
      </Section>

      {canUpdate ? (
        <Section id="details-title" title={t("planning.cohorts.detailsTitle")}>
          <div className={`${CARD} p-4 sm:p-5`}>
            <CohortForm
              action={updateCohort.bind(null, orgSlug, cohort.id)}
              defaultValues={{
                ...toCohortDetailsFormValues(cohort),
                trainingId: cohort.training_id,
              }}
              submitLabel="planning.actions.save"
              trainings={{ fixedName: cohort.training_name }}
              campuses={(campuses ?? [])
                .filter((c) => c.archived_at === null || c.id === cohort.default_campus_id)
                .map(({ id, name }) => ({ id, name }))}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}

export default function CohortPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/cohorts/[cohortId]">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <CohortDetail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
