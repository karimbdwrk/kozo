"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

// Submit button of a plain <form action={serverAction}>: disabled while the
// action runs, so a double click cannot submit twice.
export function PendingSubmitButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? t("common.loading") : children}
    </Button>
  );
}
