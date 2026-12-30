import { isIsoDate } from "@kozo/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { can, requireCentre } from "@/features/centres/queries";
import { planningAccess } from "@/features/planning/access";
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
  const access = planningAccess(centre);
  if (!access) notFound();
  const team = access === "team";

  const query = await searchParams;
  // After creating a cours, the calendar opens on its week.
  const initialDate = typeof query.date === "string" && isIsoDate(query.date) ? query.date : null;
  const [options, { timeZone }] = await Promise.all([
    getSessionFormOptions(centre.organization.id),
    getPlanningSettings(centre.organization.id),
  ]);
  const canCreate = team && can(centre, "planning", "create");

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="grid max-w-2xl gap-1">
          <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
            {team ? t("planning.calendar.title") : t("planning.calendar.trainerTitle")}
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {canCreate ? t("planning.calendar.hint") : t("planning.calendar.trainerHint")}
          </p>
        </div>
        {canCreate ? (
          <Link href={`/${orgSlug}/planning/new`} className={buttonVariants()}>
            {t("planning.sessions.actions.add")}
          </Link>
        ) : null}
      </header>
      <PageMessages searchParams={query} />
      <PlanningCalendar
        orgSlug={orgSlug}
        options={options}
        initialDate={initialDate}
        canCreate={canCreate}
        timeZone={timeZone}
        showFilters={team}
      />
    </div>
  );
}

export default function PlanningPage({ params, searchParams }: PageProps<"/[orgSlug]/planning">) {
  return (
    <main className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Planning params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
