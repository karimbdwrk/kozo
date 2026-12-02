import { Suspense } from "react";

import { requireCentre, requireModule, requirePermission } from "@/features/centres/queries";
import { HalfDaysForm } from "@/features/planning/components/half-days-form";
import { PageMessages } from "@/features/planning/components/page-messages";
import { updateHalfDays } from "@/features/planning/session-actions";
import { getPlanningSettings } from "@/features/planning/session-queries";
import { t } from "@/lib/i18n";

async function Settings({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "settings", "update");
  // Only setting for now: the half-days of the planning module.
  requireModule(centre, "planning");

  const { halfDays } = await getPlanningSettings(centre.organization.id);

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">{t("planning.settings.title")}</h1>
      <PageMessages searchParams={await searchParams} />
      <section className="grid gap-4" aria-labelledby="half-days-title">
        <div className="grid gap-1">
          <h2 id="half-days-title" className="text-lg font-semibold">
            {t("planning.settings.halfDaysTitle")}
          </h2>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {t("planning.settings.halfDaysIntro")}
          </p>
        </div>
        <HalfDaysForm action={updateHalfDays.bind(null, orgSlug)} defaultValues={halfDays} />
      </section>
    </div>
  );
}

export default function SettingsPage({ params, searchParams }: PageProps<"/[orgSlug]/settings">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Settings params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
