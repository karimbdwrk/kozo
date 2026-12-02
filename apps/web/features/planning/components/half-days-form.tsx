"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { halfDaysSchema, type HalfDaysFormValues } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

export function HalfDaysForm({
  action,
  defaultValues,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultValues: HalfDaysFormValues;
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<HalfDaysFormValues>({
    resolver: zodResolver(halfDaysSchema),
    defaultValues,
  });
  const errors = form.formState.errors;
  const field = (name: keyof HalfDaysFormValues, label: string) => (
    <FormField
      id={name}
      type="time"
      step={300}
      label={label}
      error={errors[name]?.message ?? state.fieldErrors?.[name]}
      {...form.register(name)}
    />
  );

  return (
    <form
      noValidate
      className="grid max-w-xl gap-6"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <FormError error={state.error} />
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-medium">{t("planning.sessions.slots.morning")}</legend>
        {field("morningStart", t("planning.settings.fields.start"))}
        {field("morningEnd", t("planning.settings.fields.end"))}
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-medium">{t("planning.sessions.slots.afternoon")}</legend>
        {field("afternoonStart", t("planning.settings.fields.start"))}
        {field("afternoonEnd", t("planning.settings.fields.end"))}
      </fieldset>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t("planning.actions.save")}
        </Button>
      </div>
    </form>
  );
}
