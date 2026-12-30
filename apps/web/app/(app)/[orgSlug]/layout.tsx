import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";

import { getMyProfile } from "@/features/account/queries";
import {
  CentreSidebar,
  type SidebarGroup,
  type SidebarItem,
} from "@/features/centres/components/centre-sidebar";
import { can, hasModule, requireCentre } from "@/features/centres/queries";
import { SIDEBAR_COOKIE } from "@/features/centres/sidebar-cookie";
import { planningAccess } from "@/features/planning/access";
import { requireAal2 } from "@/lib/auth/guards";
import { t } from "@/lib/i18n";

function initials(firstName: string, lastName: string, email: string): string {
  const fromName = `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`;
  return (fromName || email.charAt(0) || "?").toLocaleUpperCase("fr-FR");
}

async function Sidebar({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const [centre, user, cookieStore] = await Promise.all([
    requireCentre(orgSlug),
    requireAal2(),
    cookies(),
  ]);
  const profile = await getMyProfile(user.id);
  // Navigation is filtered for convenience only: every page checks access again.
  const isStaff = centre.roleKinds.has("staff");
  const access = planningAccess(centre);
  const base = `/${orgSlug}`;

  const steering: SidebarItem[] = [
    { href: base, label: t("nav.dashboard"), icon: "dashboard", exact: true },
  ];
  if (access) {
    steering.push({
      href: `${base}/planning`,
      label: access === "team" ? t("nav.planning") : t("nav.myPlanning"),
      icon: "planning",
    });
  }
  const catalogue: SidebarItem[] =
    access === "team"
      ? [
          { href: `${base}/trainings`, label: t("nav.trainings"), icon: "trainings" },
          { href: `${base}/cohorts`, label: t("nav.cohorts"), icon: "cohorts" },
        ]
      : [];
  const admin: SidebarItem[] = [];
  if (isStaff) admin.push({ href: `${base}/campuses`, label: t("nav.campuses"), icon: "campuses" });
  if (can(centre, "team", "read")) {
    admin.push({ href: `${base}/team`, label: t("nav.team"), icon: "team" });
  }
  if (
    can(centre, "settings", "update") &&
    (hasModule(centre, "planning") || hasModule(centre, "attendance"))
  ) {
    admin.push({ href: `${base}/settings`, label: t("nav.settings"), icon: "settings" });
  }

  const groups: SidebarGroup[] = [
    { label: t("nav.groupSteering"), items: steering },
    { label: t("nav.groupCatalogue"), items: catalogue },
    { label: t("nav.groupCentre"), items: admin },
  ].filter((g) => g.items.length > 0);

  const email = profile?.email || user.email || "";
  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ").trim();

  return (
    <CentreSidebar
      centre={{ name: centre.organization.name, href: base }}
      groups={groups}
      user={{
        initials: initials(profile?.firstName ?? "", profile?.lastName ?? "", email),
        name,
        email,
      }}
      labels={{
        nav: t("nav.label"),
        collapse: t("nav.collapse"),
        expand: t("nav.expand"),
        openMenu: t("nav.openMenu"),
        closeMenu: t("nav.closeMenu"),
        account: t("nav.account"),
        signOut: t("common.signOut"),
      }}
      initiallyCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed"}
    />
  );
}

export default function CentreLayout({ children, params }: LayoutProps<"/[orgSlug]">) {
  return (
    <div className="flex flex-1">
      <Suspense
        fallback={
          <div
            aria-hidden
            className="bg-muted/40 border-foreground/10 sticky top-0 hidden h-dvh w-64 shrink-0 border-r lg:block"
          />
        }
      >
        <Sidebar params={params} />
      </Suspense>
      {/* Room for the floating menu button on small screens. */}
      <div className="flex min-w-0 flex-1 flex-col pt-12 lg:pt-0">
        {children satisfies ReactNode}
      </div>
    </div>
  );
}
