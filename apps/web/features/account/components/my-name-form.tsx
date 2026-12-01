"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ownNameSchema, type OwnNameInput } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { updateMyName } from "@/features/account/actions";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

export function MyNameForm({ defaultValues }: { defaultValues: OwnNameInput }) {
  const { state, submit, pending } = useServerAction(updateMyName);
  const form = useForm({ resolver: zodResolver(ownNameSchema), defaultValues });
  const errors = form.formState.errors;

  return (
    <form noValidate className="grid max-w-md gap-4" onSubmit={form.handleSubmit(submit)}>
      <FormError error={state.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="firstName"
          autoComplete="given-name"
          label={t("auth.fields.firstName")}
          error={errors.firstName?.message ?? state.fieldErrors?.firstName}
          {...form.register("firstName")}
        />
        <FormField
          id="lastName"
          autoComplete="family-name"
          label={t("auth.fields.lastName")}
          error={errors.lastName?.message ?? state.fieldErrors?.lastName}
          {...form.register("lastName")}
        />
      </div>
      <div>
        <Button type="submit" variant="outline" disabled={pending || !form.formState.isDirty}>
          {pending ? t("common.loading") : t("account.actions.saveName")}
        </Button>
      </div>
    </form>
  );
}
