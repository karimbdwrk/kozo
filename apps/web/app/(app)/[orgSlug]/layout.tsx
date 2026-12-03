import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { canRunAttendance } from "@/features/attendance/access";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { can, hasModule, requireCentre } from "@/features/centres/queries";
import { t } from "@/lib/i18n";

async function CentreHeader({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  // Navigation is filtered for convenience only: every page checks access again.
  const isStaff = centre.roleKinds.has("staff");

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <span className="font-semibold">{centre.organization.name}</span>
      <nav aria-label={t("nav.label")}>
        <ul className="flex gap-4 text-sm">
          <li>
            <Link href={`/${orgSlug}`} className="hover:underline">
              {t("nav.dashboard")}
            </Link>
          </li>
          {isStaff ? (
            <li>
              <Link href={`/${orgSlug}/campuses`} className="hover:underline">
                {t("nav.campuses")}
              </Link>
            </li>
          ) : null}
          {can(centre, "planning", "read") ? (
            <>
              <li>
                <Link href={`/${orgSlug}/planning`} className="hover:underline">
                  {t("nav.planning")}
                </Link>
              </li>
              <li>
                <Link href={`/${orgSlug}/trainings`} className="hover:underline">
                  {t("nav.trainings")}
                </Link>
              </li>
              <li>
                <Link href={`/${orgSlug}/cohorts`} className="hover:underline">
                  {t("nav.cohorts")}
                </Link>
              </li>
            </>
          ) : null}
          {canRunAttendance(centre) ? (
            <li>
              <Link href={`/${orgSlug}/attendance`} className="hover:underline">
                {t("nav.attendance")}
              </Link>
            </li>
          ) : null}
          {can(centre, "settings", "update") && hasModule(centre, "planning") ? (
            <li>
              <Link href={`/${orgSlug}/settings`} className="hover:underline">
                {t("nav.settings")}
              </Link>
            </li>
          ) : null}
          {can(centre, "team", "read") ? (
            <li>
              <Link href={`/${orgSlug}/team`} className="hover:underline">
                {t("nav.team")}
              </Link>
            </li>
          ) : null}
        </ul>
      </nav>
    </div>
  );
}

export default function CentreLayout({ children, params }: LayoutProps<"/[orgSlug]">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <Suspense fallback={<span>{t("common.loading")}</span>}>
          <CentreHeader params={params} />
        </Suspense>
        <div className="flex items-center gap-4">
          <Link href="/account" className="text-sm hover:underline">
            {t("nav.account")}
          </Link>
          <SignOutButton />
        </div>
      </header>
      {children satisfies ReactNode}
    </div>
  );
}
