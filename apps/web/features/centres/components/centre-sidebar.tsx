"use client";

import {
  BookOpen,
  Building2,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { signOut } from "@/features/auth/actions";

import { SIDEBAR_COOKIE } from "../sidebar-cookie";

export type SidebarIcon =
  "dashboard" | "planning" | "trainings" | "cohorts" | "campuses" | "team" | "settings";

const ICONS: Record<SidebarIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  planning: CalendarDays,
  trainings: BookOpen,
  cohorts: UsersRound,
  campuses: Building2,
  team: Users,
  settings: Settings,
};

export type SidebarItem = {
  href: string;
  label: string;
  icon: SidebarIcon;
  // The dashboard is the centre's root: only an exact match makes it current.
  exact?: boolean;
};

export type SidebarGroup = { label: string; items: SidebarItem[] };

export type SidebarLabels = {
  nav: string;
  collapse: string;
  expand: string;
  openMenu: string;
  closeMenu: string;
  account: string;
  signOut: string;
};

type SidebarProps = {
  centre: { name: string; href: string };
  groups: SidebarGroup[];
  user: { initials: string; name: string; email: string };
  labels: SidebarLabels;
  initiallyCollapsed: boolean;
};

function isCurrent(pathname: string, item: SidebarItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

// Colour only, and the press shows instantly (no delay on the way in).
const PRESS =
  "transition-colors duration-150 active:duration-0 focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:outline-none";
const ITEM = `flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm ${PRESS}`;
const IDLE =
  "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground active:bg-foreground/10";
const CURRENT = "bg-foreground/[0.07] text-foreground font-medium";

// The sidebar's content, shared by the desktop column and the mobile drawer.
function SidebarBody({
  centre,
  groups,
  user,
  labels,
  collapsed,
  onToggle,
  onClose,
}: Omit<SidebarProps, "initiallyCollapsed"> & {
  collapsed: boolean;
  onToggle?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  // In the icon rail, labels stay in the accessibility tree (sr-only) and
  // show on hover as a native tooltip.
  const text = collapsed ? "sr-only" : "truncate";

  return (
    <div className="flex h-full flex-col gap-4 px-3 py-3">
      <div className={`flex items-center gap-2 ${collapsed ? "flex-col" : ""}`}>
        <Link
          href={centre.href}
          title={collapsed ? centre.name : undefined}
          className={`flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 ${PRESS} hover:bg-foreground/[0.05] active:bg-foreground/10 ${collapsed ? "w-11 flex-none justify-center px-0" : ""}`}
        >
          <span
            aria-hidden
            className="bg-foreground text-background flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold"
          >
            {centre.name.trim().charAt(0).toLocaleUpperCase("fr-FR")}
          </span>
          <span
            className={`${collapsed ? "sr-only" : "line-clamp-2"} text-sm leading-tight font-semibold tracking-[-0.01em]`}
          >
            {centre.name}
          </span>
        </Link>
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? labels.expand : labels.collapse}
            title={collapsed ? labels.expand : labels.collapse}
            aria-expanded={!collapsed}
            className={`text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg ${PRESS} ${IDLE}`}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        ) : null}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.closeMenu}
            className={`text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg ${PRESS} ${IDLE}`}
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <nav
        aria-label={labels.nav}
        className="-mx-1 grid flex-1 content-start gap-5 overflow-y-auto px-1"
      >
        {groups.map((group) => (
          <div key={group.label} className="grid gap-0.5">
            <p
              className={`text-muted-foreground px-2.5 pb-1 text-xs font-medium ${collapsed ? "sr-only" : ""}`}
            >
              {group.label}
            </p>
            {collapsed ? (
              <span aria-hidden className="bg-foreground/10 mx-2.5 mb-1 h-px first:hidden" />
            ) : null}
            <ul className="grid gap-0.5">
              {group.items.map((item) => {
                const current = isCurrent(pathname, item);
                const Icon = ICONS[item.icon];
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={current ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      onClick={onClose}
                      className={`${ITEM} ${current ? CURRENT : IDLE} ${collapsed ? "justify-center px-0" : ""}`}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      <span className={text}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div
        className={`border-foreground/10 flex items-center gap-1 border-t pt-3 ${collapsed ? "flex-col" : ""}`}
      >
        <Link
          href="/account"
          title={collapsed ? labels.account : undefined}
          onClick={onClose}
          className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 ${PRESS} hover:bg-foreground/[0.05] active:bg-foreground/10 ${collapsed ? "flex-none" : ""}`}
        >
          <span
            aria-hidden
            className="bg-foreground/10 text-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
          >
            {user.initials}
          </span>
          <span className={collapsed ? "sr-only" : "grid min-w-0 leading-tight"}>
            <span className="truncate text-sm font-medium">{user.name || labels.account}</span>
            {user.email ? (
              <span className="text-muted-foreground truncate text-xs">{user.email}</span>
            ) : null}
          </span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            aria-label={labels.signOut}
            title={labels.signOut}
            className={`text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg ${PRESS} ${IDLE}`}
          >
            <LogOut aria-hidden className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

// Left sidebar of the back-office: a column on wide screens (can be folded
// into an icon rail, remembered in a cookie), a drawer on small ones.
export function CentreSidebar(props: SidebarProps) {
  const [collapsed, setCollapsed] = useState(props.initiallyCollapsed);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    // Not sensitive: only how the user likes the menu.
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  const close = () => dialogRef.current?.close();

  // Navigating closes the drawer (the link's own click also does).
  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  return (
    <>
      {/* Wide screens: a column that stays while the page scrolls. */}
      <aside
        className={`bg-muted/40 border-foreground/10 sticky top-0 hidden h-dvh shrink-0 border-r transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block ${
          collapsed ? "w-[4.25rem]" : "w-64"
        }`}
      >
        <SidebarBody {...props} collapsed={collapsed} onToggle={toggle} />
      </aside>

      {/* Small screens: no bar at the top, only a floating button. */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-label={props.labels.openMenu}
        aria-haspopup="dialog"
        className={`bg-background/80 ring-foreground/10 [@media(prefers-contrast:more)]:bg-background [@media(prefers-reduced-transparency:reduce)]:bg-background fixed top-3 left-3 z-40 flex size-10 items-center justify-center rounded-full shadow-sm ring-1 backdrop-blur-xl backdrop-saturate-150 lg:hidden [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none ${PRESS} active:bg-muted`}
      >
        <Menu aria-hidden className="size-5" />
      </button>

      {/* The drawer slides in from the left and leaves the same way. */}
      <dialog
        ref={dialogRef}
        aria-label={props.labels.nav}
        onClick={(e) => {
          // A click on the dimmed backdrop (outside the panel) closes it.
          if (e.target === e.currentTarget) close();
        }}
        onClose={() => triggerRef.current?.focus()}
        className="bg-background text-foreground backdrop:bg-foreground/30 fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(18rem,85vw)] max-w-none -translate-x-full p-0 shadow-xl transition-[translate,display,overlay] transition-discrete duration-300 ease-out backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-300 open:translate-x-0 open:backdrop:opacity-100 motion-reduce:transition-none motion-reduce:backdrop:transition-none lg:hidden starting:open:-translate-x-full starting:open:backdrop:opacity-0"
      >
        <SidebarBody {...props} collapsed={false} onClose={close} />
      </dialog>
    </>
  );
}
