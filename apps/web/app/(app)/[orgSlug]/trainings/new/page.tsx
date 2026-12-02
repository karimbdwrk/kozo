import { emptyTrainingForm } from "@kozo/shared";
import Link from "next/link";
import { Suspense } from "react";

import { requireCentre, requirePermission } from "@/features/centres/queries";
import { createTraining } from "@/features/planning/actions";
import { TrainingForm } from "@/features/planning/components/training-form";
import { t } from "@/lib/i18n";

async function NewTraining({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "create");

  return (
    <>
      <Link
        href={`/${orgSlug}/trainings`}
        className="text-muted-foreground text-sm hover:underline"
      >
        {t("planning.trainings.back")}
      </Link>
      <h1 className="text-2xl font-semibold">{t("planning.trainings.new.title")}</h1>
      <TrainingForm
        action={createTraining.bind(null, orgSlug)}
        defaultValues={emptyTrainingForm}
        submitLabel="planning.trainings.actions.create"
      />
    </>
  );
}

export default function NewTrainingPage({ params }: PageProps<"/[orgSlug]/trainings/new">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <NewTraining params={params} />
      </Suspense>
    </main>
  );
}
