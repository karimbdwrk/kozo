import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import {
  addCampusTrainer,
  removeCampusTrainer,
  suggestCampusPosition,
  updateCampus,
} from "@/features/campuses/actions";
import { CampusForm } from "@/features/campuses/components/campus-form";
import { CampusTrainerForm } from "@/features/campuses/components/campus-trainer-form";
import { getCampus, toCampusFormValues } from "@/features/campuses/queries";
import { getCampusTrainers } from "@/features/campuses/trainer-queries";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { t } from "@/lib/i18n";

const NOTICES: Record<string, string> = {
  trainerAdded: "campuses.trainers.notices.added",
  trainerRemoved: "campuses.trainers.notices.removed",
};

async function EditCampus({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; campusId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug, campusId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "campuses", "update");

  if (!z.uuid().safeParse(campusId).success) notFound();
  const campus = await getCampus(centre.organization.id, campusId);
  if (!campus || campus.archived_at !== null) notFound();
  const trainers = await getCampusTrainers(centre.organization.id, campus.id);

  const query = await searchParams;
  const notice = typeof query.notice === "string" ? NOTICES[query.notice] : undefined;

  return (
    <div className="grid gap-10">
      <CampusForm
        action={updateCampus.bind(null, orgSlug, campus.id)}
        suggestPosition={suggestCampusPosition.bind(null, orgSlug)}
        defaultValues={toCampusFormValues(campus)}
        submitLabel="campuses.actions.save"
      />

      <section className="grid max-w-2xl gap-4" aria-labelledby="trainers-title">
        <div className="grid gap-1">
          <h2 id="trainers-title" className="text-lg font-semibold">
            {t("campuses.trainers.title")}
          </h2>
          <p className="text-muted-foreground text-sm">{t("campuses.trainers.hint")}</p>
        </div>
        {notice ? (
          <Alert role="status">
            <AlertDescription>{t(notice)}</AlertDescription>
          </Alert>
        ) : null}
        {query.error === "generic" ? <FormError error="common.genericError" /> : null}
        {trainers === null ? (
          <FormError error="common.genericError" />
        ) : (
          <>
            {trainers.attached.length === 0 ? (
              <p className="text-muted-foreground">{t("campuses.trainers.empty")}</p>
            ) : (
              <ul className="grid gap-2">
                {trainers.attached.map((tr) => (
                  <li
                    key={tr.linkId}
                    className="flex items-center justify-between gap-4 rounded-lg border p-3"
                  >
                    <span>{tr.label}</span>
                    <form action={removeCampusTrainer.bind(null, orgSlug, campus.id, tr.linkId)}>
                      <Button type="submit" variant="ghost" size="sm">
                        {t("campuses.trainers.actions.remove")}
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {trainers.available.length > 0 ? (
              <CampusTrainerForm
                action={addCampusTrainer.bind(null, orgSlug, campus.id)}
                trainers={trainers.available}
              />
            ) : trainers.attached.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("campuses.trainers.noTrainer")}</p>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

export default function EditCampusPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/campuses/[campusId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">{t("campuses.edit.title")}</h1>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <EditCampus params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
