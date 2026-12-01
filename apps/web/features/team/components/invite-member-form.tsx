"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  emptyInviteMemberForm,
  inviteMemberSchema,
  type InviteMemberFormValues,
  type InviteMemberInput,
} from "@kozo/shared";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

import type { RoleOption, ScopeOption } from "../queries";
import { RoleFields } from "./role-fields";

export function InviteMemberForm({
  action,
  roles,
  companies,
  funders,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  roles: RoleOption[];
  companies: ScopeOption[];
  funders: ScopeOption[];
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<InviteMemberFormValues, unknown, InviteMemberInput>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: emptyInviteMemberForm,
  });
  const errors = form.formState.errors;
  const roleId = useWatch({ control: form.control, name: "roleId" });

  return (
    <form
      noValidate
      className="grid max-w-md gap-6"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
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
      <FormField
        id="email"
        type="email"
        autoComplete="off"
        label={t("team.fields.email")}
        hint={t("team.fields.emailHint")}
        error={errors.email?.message ?? state.fieldErrors?.email}
        {...form.register("email")}
      />
      <RoleFields
        roles={roles}
        companies={companies}
        funders={funders}
        roleId={roleId}
        roleProps={form.register("roleId")}
        companyProps={form.register("companyId")}
        funderProps={form.register("funderId")}
        errors={{
          roleId: errors.roleId?.message ?? state.fieldErrors?.roleId,
          companyId: errors.companyId?.message ?? state.fieldErrors?.companyId,
          funderId: errors.funderId?.message ?? state.fieldErrors?.funderId,
        }}
      />
      <Button type="submit" disabled={pending}>
        {pending ? t("common.loading") : t("team.actions.sendInvitation")}
      </Button>
    </form>
  );
}
