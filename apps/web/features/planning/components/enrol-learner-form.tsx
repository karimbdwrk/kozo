"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { enrolLearnerSchema } from "@kozo/shared";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { SelectField } from "@/features/team/components/role-fields";
import { t } from "@/lib/i18n";

import type { LearnerOption } from "../queries";

type EnrolValues = z.input<typeof enrolLearnerSchema>;

export function EnrolLearnerForm({
  action,
  learners,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  learners: LearnerOption[];
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<EnrolValues>({
    resolver: zodResolver(enrolLearnerSchema),
    defaultValues: { membershipId: "" },
  });
  const error = form.formState.errors.membershipId?.message ?? state.fieldErrors?.membershipId;

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      {/* Only takes a grid row when there is something to say. */}
      {state.error ? (
        <div className="sm:col-span-2">
          <FormError error={state.error} />
        </div>
      ) : null}
      <SelectField
        id="membershipId"
        label={t("planning.enrolments.fields.learner")}
        error={error}
        {...form.register("membershipId")}
      >
        <option value="">{t("planning.enrolments.fields.learnerPlaceholder")}</option>
        {learners.map((learner) => (
          <option key={learner.membershipId} value={learner.membershipId}>
            {learner.label}
          </option>
        ))}
      </SelectField>
      <div className="sm:pt-6">
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t("planning.enrolments.actions.enrol")}
        </Button>
      </div>
    </form>
  );
}
