import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { getMyProfile } from "@/features/account/queries";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { CentreNav, type CentreNavItem } from "@/features/centres/components/centre-nav";
import { can, hasModule, requireCentre } from "@/features/centres/queries";
import { planningAccess } from "@/features/planning/access";
import { requireAal2 } from "@/lib/auth/guards";
import { t } from "@/lib/i18n";

function initials(firstName: string, lastName: string, email: string): string {
  const fromName = `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`;
  return (fromName || email.charAt(0) || "?").toLocaleUpperCase("fr-FR");
}

// Same press feedback as the menu: colour only, instant on the way in.
const PRESS =
  "transition-colors duration-150 active:duration-0 focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:outline-none";

async function CentreHeader({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const [centre, user] = await Promise.all([requireCentre(orgSlug), requireAal2()]);
  const profile = await getMyProfile(user.id);
  // Navigation is filtered for convenience only: every page checks access again.
  const isStaff = centre.roleKinds.has("staff");
  const access = planningAccess(centre);
  const base = `/${orgSlug}`;

  const items: CentreNavItem[] = [{ href: base, label: t("nav.dashboard"), exact: true }];
  if (access) {
    items.push({
      href: `${base}/planning`,
      label: access === "team" ? t("nav.planning") : t("nav.myPlanning"),
    });
  }
  if (access === "team") {
    items.push(
      { href: `${base}/trainings`, label: t("nav.trainings") },
      { href: `${base}/cohorts`, label: t("nav.cohorts") },
    );
  }
  if (isStaff) items.push({ href: `${base}/campuses`, label: t("nav.campuses") });
  if (can(centre, "team", "read")) items.push({ href: `${base}/team`, label: t("nav.team") });
  if (
    can(centre, "settings", "update") &&
    (hasModule(centre, "planning") || hasModule(centre, "attendance"))
  ) {
    items.push({ href: `${base}/settings`, label: t("nav.settings") });
  }

  const name = centre.organization.name;
  const me = initials(
    profile?.firstName ?? "",
    profile?.lastName ?? "",
    profile?.email || user.email || "",
  );

  return (
    <div className="flex flex-wrap items-center gap-x-4 lg:flex-nowrap">
      <Link
        href={base}
        className={`-ml-1.5 flex h-14 min-w-0 items-center gap-2.5 rounded-lg px-1.5 ${PRESS} hover:opacity-80 active:opacity-60`}
      >
        <span
          aria-hidden
          className="bg-foreground text-background flex size-7 shrink-0 items-center justify-center rounded-lg text-sm font-semibold"
        >
          {name.trim().charAt(0).toLocaleUpperCase("fr-FR")}
        </span>
        <span className="truncate font-semibold tracking-[-0.01em]">{name}</span>
      </Link>

      <div className="order-last w-full pb-2 lg:order-none lg:w-auto lg:min-w-0 lg:flex-1 lg:pb-0">
        <CentreNav label={t("nav.label")} items={items} />
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <div className="hidden sm:block">
          <SignOutButton />
        </div>
        <Link
          href="/account"
          aria-label={t("nav.account")}
          title={t("nav.account")}
          className={`bg-muted text-foreground hover:bg-foreground/10 active:bg-foreground/15 flex size-8 items-center justify-center rounded-full text-xs font-semibold ${PRESS}`}
        >
          {me}
        </Link>
      </div>
    </div>
  );
}

export default function CentreLayout({ children, params }: LayoutProps<"/[orgSlug]">) {
  return (
    <div className="flex flex-1 flex-col">
      {/* A translucent bar the page scrolls under; solid when the system
          asks for less transparency or more contrast. */}
      <header className="bg-background/80 border-foreground/10 [@media(prefers-contrast:more)]:bg-background [@media(prefers-reduced-transparency:reduce)]:bg-background sticky top-0 z-40 border-b px-4 backdrop-blur-xl backdrop-saturate-150 sm:px-6 [@media(prefers-contrast:more)]:backdrop-blur-none [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none">
        <Suspense
          fallback={
            <div className="flex h-14 items-center gap-2.5">
              <span aria-hidden className="bg-muted size-7 rounded-lg" />
              <span className="sr-only">{t("common.loading")}</span>
            </div>
          }
        >
          <CentreHeader params={params} />
        </Suspense>
      </header>
      {children satisfies ReactNode}
    </div>
  );
}
