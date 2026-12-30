import { Suspense } from "react";

import { can, hasModule, requireCentre } from "@/features/centres/queries";
import { StaffDashboard } from "@/features/dashboard/staff-dashboard";
import { TrainerDashboard } from "@/features/dashboard/trainer-dashboard";
import { t } from "@/lib/i18n";

async function Dashboard({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  // Access is checked again here (layouts and pages render independently).
  const centre = await requireCentre(orgSlug);
  // The centre team (anyone who may read the planning) gets the centre view;
  // RLS still decides what each query returns.
  if (hasModule(centre, "planning") && can(centre, "planning", "read")) {
    return <StaffDashboard centre={centre} />;
  }
  if (centre.roleKinds.has("trainer") && hasModule(centre, "planning")) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
          {t("dashboard.title")}
        </h1>
        <TrainerDashboard centre={centre} />
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
        {t("dashboard.title")}
      </h1>
      <p className="text-muted-foreground">{t("dashboard.empty")}</p>
    </div>
  );
}

export default function CentrePage({ params }: PageProps<"/[orgSlug]">) {
  return (
    <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Dashboard params={params} />
      </Suspense>
    </main>
  );
}
