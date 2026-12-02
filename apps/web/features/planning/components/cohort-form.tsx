"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { cohortSchema, type CohortFormValues, type CohortInput } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { SelectField } from "@/features/team/components/role-fields";
import { t, type MessageKey } from "@/lib/i18n";

type Option = { id: string; name: string };

type CohortFormProps = {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultValues: CohortFormValues;
  submitLabel: MessageKey;
  // Creation: the training is chosen here. Edition: it is fixed (its cours
  // use its modules) and shown as text.
  trainings: Option[] | { fixedName: string };
  campuses: Option[];
};

export function CohortForm({
  action,
  defaultValues,
  submitLabel,
  trainings,
  campuses,
}: CohortFormProps) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<CohortFormValues, unknown, CohortInput>({
    resolver: zodResolver(cohortSchema),
    defaultValues,
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      className="grid max-w-xl gap-6"
      // On edit the server validates without the training (it cannot change).
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <FormError error={state.error} />
      {Array.isArray(trainings) ? (
        <SelectField
          id="trainingId"
          label={t("planning.cohorts.fields.training")}
          hint={t("planning.cohorts.fields.trainingHint")}
          error={errors.trainingId?.message ?? state.fieldErrors?.trainingId}
          {...form.register("trainingId")}
        >
          <option value="">{t("planning.cohorts.fields.trainingPlaceholder")}</option>
          {trainings.map((training) => (
            <option key={training.id} value={training.id}>
              {training.name}
            </option>
          ))}
        </SelectField>
      ) : (
        <div className="grid gap-1">
          <p className="text-sm font-medium">{t("planning.cohorts.fields.training")}</p>
          <p>{trainings.fixedName}</p>
        </div>
      )}
      <FormField
        id="name"
        label={t("planning.cohorts.fields.name")}
        hint={t("planning.cohorts.fields.nameHint")}
        error={errors.name?.message ?? state.fieldErrors?.name}
        {...form.register("name")}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <FormField
          id="startsOn"
          type="date"
          label={t("planning.cohorts.fields.startsOn")}
          error={errors.startsOn?.message ?? state.fieldErrors?.startsOn}
          {...form.register("startsOn")}
        />
        <FormField
          id="endsOn"
          type="date"
          label={t("planning.cohorts.fields.endsOn")}
          error={errors.endsOn?.message ?? state.fieldErrors?.endsOn}
          {...form.register("endsOn")}
        />
      </div>
      <SelectField
        id="defaultCampusId"
        label={t("planning.cohorts.fields.defaultCampus")}
        hint={t("planning.cohorts.fields.defaultCampusHint")}
        error={errors.defaultCampusId?.message ?? state.fieldErrors?.defaultCampusId}
        {...form.register("defaultCampusId")}
      >
        <option value="">{t("planning.cohorts.fields.noCampus")}</option>
        {campuses.map((campus) => (
          <option key={campus.id} value={campus.id}>
            {campus.name}
          </option>
        ))}
      </SelectField>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t(submitLabel)}
        </Button>
      </div>
    </form>
  );
}
