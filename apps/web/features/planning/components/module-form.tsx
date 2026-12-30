"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  trainingModuleSchema,
  type TrainingModuleFormValues,
  type TrainingModuleInput,
} from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t, type MessageKey } from "@/lib/i18n";

type ModuleFormProps = {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultValues: TrainingModuleFormValues;
  submitLabel: MessageKey;
  // Inline variant (on the training page): fields side by side.
  inline?: boolean;
};

export function ModuleForm({
  action,
  defaultValues,
  submitLabel,
  inline = false,
}: ModuleFormProps) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<TrainingModuleFormValues, unknown, TrainingModuleInput>({
    resolver: zodResolver(trainingModuleSchema),
    defaultValues,
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      className={
        inline ? "grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-start" : "grid max-w-md gap-6"
      }
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      {/* Only takes a grid row when there is something to say. */}
      {state.error ? (
        <div className={inline ? "sm:col-span-3" : undefined}>
          <FormError error={state.error} />
        </div>
      ) : null}
      <FormField
        id="module-name"
        label={t("planning.modules.fields.name")}
        error={errors.name?.message ?? state.fieldErrors?.name}
        {...form.register("name")}
      />
      <FormField
        id="module-hours"
        inputMode="decimal"
        label={t("planning.modules.fields.plannedHours")}
        hint={t("planning.modules.fields.plannedHoursHint")}
        error={errors.plannedHours?.message ?? state.fieldErrors?.plannedHours}
        {...form.register("plannedHours")}
      />
      <div className={inline ? "sm:pt-6" : undefined}>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t(submitLabel)}
        </Button>
      </div>
    </form>
  );
}
