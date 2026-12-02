"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { trainingSchema, type TrainingFormValues, type TrainingInput } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t, type MessageKey } from "@/lib/i18n";

import { TextAreaField } from "./text-area-field";

type TrainingFormProps = {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultValues: TrainingFormValues;
  submitLabel: MessageKey;
};

export function TrainingForm({ action, defaultValues, submitLabel }: TrainingFormProps) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<TrainingFormValues, unknown, TrainingInput>({
    resolver: zodResolver(trainingSchema),
    defaultValues,
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      className="grid max-w-xl gap-6"
      // Client validation first, then the raw values go to the server, which
      // validates them again with the same schema.
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <FormError error={state.error} />
      <FormField
        id="name"
        label={t("planning.trainings.fields.name")}
        hint={t("planning.trainings.fields.nameHint")}
        error={errors.name?.message ?? state.fieldErrors?.name}
        {...form.register("name")}
      />
      <FormField
        id="code"
        label={t("planning.trainings.fields.code")}
        hint={t("planning.trainings.fields.codeHint")}
        error={errors.code?.message ?? state.fieldErrors?.code}
        {...form.register("code")}
      />
      <TextAreaField
        id="description"
        label={t("planning.trainings.fields.description")}
        error={errors.description?.message ?? state.fieldErrors?.description}
        {...form.register("description")}
      />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t(submitLabel)}
        </Button>
      </div>
    </form>
  );
}
