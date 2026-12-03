"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { attestSchema } from "@kozo/shared";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

type AttestValues = z.input<typeof attestSchema>;

// "Marquer présent" for one learner: last resort, the reason is mandatory.
export function AttestForm({
  action,
  membershipId,
  learnerName,
  onDone,
  onCancel,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  membershipId: string;
  learnerName: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<AttestValues>({
    resolver: zodResolver(attestSchema),
    defaultValues: { membershipId, reason: "" },
  });
  const done = state.data?.attested === membershipId;

  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);

  const id = `reason-${membershipId}`;
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <FormError error={state.error} />
      <FormField
        id={id}
        label={t("attendance.attest.reasonLabel").replace("{name}", learnerName)}
        hint={t("attendance.attest.reasonHint")}
        error={form.formState.errors.reason?.message ?? state.fieldErrors?.reason}
        autoFocus
        {...form.register("reason")}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t("attendance.attest.submit")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("attendance.attest.cancel")}
        </Button>
      </div>
    </form>
  );
}
