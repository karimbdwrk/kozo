import { Compass } from "lucide-react";
import type { ReactNode } from "react";

import { t } from "@/lib/i18n";

// Shared look of the "page not found" screens: one calm message and a single
// way back. The entrance is a short fade (no slide when motion is reduced).
export function NotFoundView({ body, action }: { body: string; action: ReactNode }) {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 motion-reduce:slide-in-from-bottom-0 mx-auto grid w-full max-w-md justify-items-center gap-6 text-center duration-300">
      <div className="bg-card ring-foreground/10 grid size-16 place-items-center rounded-2xl shadow-sm ring-1">
        <Compass aria-hidden className="text-muted-foreground size-7" strokeWidth={1.75} />
      </div>
      <div className="grid gap-2">
        <p className="text-muted-foreground text-sm font-medium tabular-nums">
          {t("notFound.code")}
        </p>
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-4xl">
          {t("notFound.title")}
        </h1>
        <p className="text-muted-foreground leading-relaxed text-pretty">{body}</p>
      </div>
      {action}
    </div>
  );
}
