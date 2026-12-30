import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

// Shared look of the catalogue pages (trainings, cohorts): grouped cards of
// rows, like a settings list.

export const CARD = "bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1";
export const CARD_LIST = `${CARD} divide-foreground/10 divide-y`;
// Pressed feedback is instant (no delay on the way in), colour only.
export const ROW =
  "relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-muted/60 active:bg-muted active:duration-0";
export const STATIC_ROW = "flex items-center gap-3 px-4 py-3";
// The link covers the whole row; other controls on it sit above (relative z-10).
export const STRETCHED =
  "focus-visible:after:ring-ring/50 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset";
// Bottom part of a card holding its "add" form.
export const CARD_FOOTER = "bg-muted/40 border-foreground/10 grid gap-3 border-t px-4 py-4";
export const PAGE_TITLE =
  "text-2xl leading-tight font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-3xl";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground -ml-1 inline-flex w-fit max-w-full items-center gap-0.5 rounded-md py-1 pr-2 text-sm transition-colors duration-150"
    >
      <ChevronLeft aria-hidden className="size-4 shrink-0" />
      <span className="truncate">{children}</span>
    </Link>
  );
}

export function Section({
  id,
  title,
  hint,
  action,
  children,
}: {
  id: string;
  title: ReactNode;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1">
        <div className="grid min-w-0 flex-1 basis-64 gap-0.5">
          <h2 id={id} className="text-lg leading-snug font-semibold tracking-[-0.01em]">
            {title}
          </h2>
          {hint ? <p className="text-muted-foreground text-sm leading-relaxed">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// A rounded tile with the first letter of a name (trainings, cohorts) or
// initials (people).
export function Initial({
  text,
  muted,
  round,
}: {
  text: string;
  muted?: boolean;
  round?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`flex size-9 shrink-0 items-center justify-center text-sm font-semibold ${
        round ? "rounded-full" : "rounded-lg"
      } ${muted ? "bg-muted text-muted-foreground" : "bg-foreground/[0.07] text-foreground"}`}
    >
      {text}
    </span>
  );
}

export function firstLetter(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase("fr-FR") || "·";
}
