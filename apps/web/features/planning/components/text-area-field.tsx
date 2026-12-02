import type { ComponentProps } from "react";

import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

type TextAreaFieldProps = ComponentProps<"textarea"> & {
  id: string;
  label: string;
  // Message key (from zod or the server), translated here.
  error?: string | undefined;
};

export function TextAreaField({ id, label, error, ...props }: TextAreaFieldProps) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <textarea
        id={id}
        rows={4}
        className="border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30 w-full rounded-lg border bg-transparent px-2.5 py-2 text-base outline-none focus-visible:ring-3 md:text-sm"
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        {...props}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-destructive text-sm">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
