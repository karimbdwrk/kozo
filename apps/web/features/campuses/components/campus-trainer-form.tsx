"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { campusTrainerSchema } from "@kozo/shared";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { SelectField } from "@/features/team/components/role-fields";
import { t } from "@/lib/i18n";

import type { TrainerOption } from "../trainer-queries";

type Values = z.input<typeof campusTrainerSchema>;

export function CampusTrainerForm({
  action,
  trainers,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  trainers: TrainerOption[];
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<Values>({
    resolver: zodResolver(campusTrainerSchema),
    defaultValues: { membershipId: "" },
  });
  const error = form.formState.errors.membershipId?.message ?? state.fieldErrors?.membershipId;

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <div className="sm:col-span-2">
        <FormError error={state.error} />
      </div>
      <SelectField
        id="membershipId"
        label={t("campuses.trainers.fields.trainer")}
        error={error}
        {...form.register("membershipId")}
      >
        <option value="">{t("campuses.trainers.fields.placeholder")}</option>
        {trainers.map((tr) => (
          <option key={tr.membershipId} value={tr.membershipId}>
            {tr.label}
          </option>
        ))}
      </SelectField>
      <div className="sm:pt-6">
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t("campuses.trainers.actions.add")}
        </Button>
      </div>
    </form>
  );
}
