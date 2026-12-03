import { isIsoDate } from "@kozo/shared";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { PageMessages } from "@/features/planning/components/page-messages";
import { PlanningCalendar } from "@/features/planning/components/planning-calendar";
import { getPlanningSettings, getSessionFormOptions } from "@/features/planning/session-queries";
import { t } from "@/lib/i18n";

async function Planning({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "read");

  const query = await searchParams;
  // After creating a cours, the calendar opens on its week.
  const initialDate = typeof query.date === "string" && isIsoDate(query.date) ? query.date : null;
  const [options, { timeZone }] = await Promise.all([
    getSessionFormOptions(centre.organization.id),
    getPlanningSettings(centre.organization.id),
  ]);
  const canCreate = can(centre, "planning", "create");

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t("planning.calendar.title")}</h1>
        {canCreate ? (
          <Link href={`/${orgSlug}/planning/new`} className={buttonVariants()}>
            {t("planning.sessions.actions.add")}
          </Link>
        ) : null}
      </div>
      {canCreate ? (
        <p className="text-muted-foreground text-sm">{t("planning.calendar.hint")}</p>
      ) : null}
      <PageMessages searchParams={query} />
      <PlanningCalendar
        orgSlug={orgSlug}
        options={options}
        initialDate={initialDate}
        canCreate={canCreate}
        timeZone={timeZone}
      />
    </div>
  );
}

export default function PlanningPage({ params, searchParams }: PageProps<"/[orgSlug]/planning">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Planning params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
