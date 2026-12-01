"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordSchema } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { changeMyPassword } from "@/features/account/actions";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

export function ChangePasswordForm() {
  const { state, submit, pending } = useServerAction(changeMyPassword);
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const errors = form.formState.errors;

  return (
    <form noValidate className="grid max-w-md gap-4" onSubmit={form.handleSubmit(submit)}>
      <FormError error={state.error} />
      <FormField
        id="password"
        type="password"
        autoComplete="new-password"
        label={t("auth.fields.newPassword")}
        hint={t("auth.fields.passwordHint")}
        error={errors.password?.message ?? state.fieldErrors?.password}
        {...form.register("password")}
      />
      <FormField
        id="confirmPassword"
        type="password"
        autoComplete="new-password"
        label={t("auth.fields.confirmPassword")}
        error={errors.confirmPassword?.message ?? state.fieldErrors?.confirmPassword}
        {...form.register("confirmPassword")}
      />
      <div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? t("common.loading") : t("account.actions.changePassword")}
        </Button>
      </div>
    </form>
  );
}
