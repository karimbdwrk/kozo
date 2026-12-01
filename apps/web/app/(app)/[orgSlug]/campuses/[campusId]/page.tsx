import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { suggestCampusPosition, updateCampus } from "@/features/campuses/actions";
import { CampusForm } from "@/features/campuses/components/campus-form";
import { getCampus, toCampusFormValues } from "@/features/campuses/queries";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { t } from "@/lib/i18n";

async function EditCampus({ params }: { params: Promise<{ orgSlug: string; campusId: string }> }) {
  const { orgSlug, campusId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "campuses", "update");

  if (!z.uuid().safeParse(campusId).success) notFound();
  const campus = await getCampus(centre.organization.id, campusId);
  if (!campus || campus.archived_at !== null) notFound();

  return (
    <CampusForm
      action={updateCampus.bind(null, orgSlug, campus.id)}
      suggestPosition={suggestCampusPosition.bind(null, orgSlug)}
      defaultValues={toCampusFormValues(campus)}
      submitLabel="campuses.actions.save"
    />
  );
}

export default function EditCampusPage({ params }: PageProps<"/[orgSlug]/campuses/[campusId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">{t("campuses.edit.title")}</h1>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <EditCampus params={params} />
      </Suspense>
    </main>
  );
}
