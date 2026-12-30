"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export type CentreNavItem = {
  href: string;
  label: string;
  // The dashboard is the centre's root: only an exact match makes it current.
  exact?: boolean;
};

function isCurrent(pathname: string, item: CentreNavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

// Only colours change, and the press shows instantly (no delay on the way
// in): nothing moves, so there is no reduced-motion variant to provide.
const LINK =
  "flex h-8 items-center rounded-full px-3 text-sm whitespace-nowrap transition-colors duration-150 active:duration-0 focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:outline-none";
const IDLE = "text-muted-foreground hover:bg-muted/60 hover:text-foreground active:bg-muted";
const CURRENT = "bg-foreground/[0.07] text-foreground font-medium";

export function CentreNav({ label, items }: { label: string; items: CentreNavItem[] }) {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);

  // On a narrow screen the menu scrolls sideways: bring the current page into
  // view, without moving the page itself.
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    const left = current.offsetLeft - list.offsetLeft;
    const right = left + current.offsetWidth;
    if (left < list.scrollLeft || right > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = left - 16;
    }
  }, [pathname]);

  return (
    <nav aria-label={label} className="min-w-0">
      <ul
        ref={listRef}
        className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_1rem,black_calc(100%-1.5rem),transparent)] px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:[mask-image:none] lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const current = isCurrent(pathname, item);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`${LINK} ${current ? CURRENT : IDLE}`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
