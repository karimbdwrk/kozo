"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { memberNameSchema, type MemberNameInput } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

export function MemberNameForm({
  action,
  defaultValues,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultValues: MemberNameInput;
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm({ resolver: zodResolver(memberNameSchema), defaultValues });
  const errors = form.formState.errors;

  return (
    <form noValidate className="grid max-w-md gap-4" onSubmit={form.handleSubmit(submit)}>
      <FormError error={state.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="firstName"
          autoComplete="off"
          label={t("auth.fields.firstName")}
          error={errors.firstName?.message ?? state.fieldErrors?.firstName}
          {...form.register("firstName")}
        />
        <FormField
          id="lastName"
          autoComplete="off"
          label={t("auth.fields.lastName")}
          error={errors.lastName?.message ?? state.fieldErrors?.lastName}
          {...form.register("lastName")}
        />
      </div>
      <p className="text-muted-foreground text-sm">{t("team.member.nameHint")}</p>
      <div>
        <Button type="submit" variant="outline" disabled={pending || !form.formState.isDirty}>
          {pending ? t("common.loading") : t("team.actions.saveName")}
        </Button>
      </div>
    </form>
  );
}
