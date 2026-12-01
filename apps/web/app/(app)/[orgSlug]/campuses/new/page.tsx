import { emptyCampusForm } from "@kozo/shared";
import { Suspense } from "react";

import { createCampus, suggestCampusPosition } from "@/features/campuses/actions";
import { CampusForm } from "@/features/campuses/components/campus-form";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { t } from "@/lib/i18n";

async function NewCampus({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "campuses", "create");

  return (
    <CampusForm
      action={createCampus.bind(null, orgSlug)}
      suggestPosition={suggestCampusPosition.bind(null, orgSlug)}
      defaultValues={emptyCampusForm}
      submitLabel="campuses.actions.create"
    />
  );
}

export default function NewCampusPage({ params }: PageProps<"/[orgSlug]/campuses/new">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">{t("campuses.new.title")}</h1>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <NewCampus params={params} />
      </Suspense>
    </main>
  );
}
