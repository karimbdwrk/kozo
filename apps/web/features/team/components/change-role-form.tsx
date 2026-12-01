"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { memberRoleSchema, type MemberRoleFormValues, type MemberRoleInput } from "@kozo/shared";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

import type { RoleOption, ScopeOption } from "../queries";
import { RoleFields } from "./role-fields";

export function ChangeRoleForm({
  action,
  roles,
  companies,
  funders,
  defaultValues,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  roles: RoleOption[];
  companies: ScopeOption[];
  funders: ScopeOption[];
  defaultValues: MemberRoleFormValues;
}) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<MemberRoleFormValues, unknown, MemberRoleInput>({
    resolver: zodResolver(memberRoleSchema),
    defaultValues,
  });
  const errors = form.formState.errors;
  const roleId = useWatch({ control: form.control, name: "roleId" });

  return (
    <form
      noValidate
      className="grid max-w-md gap-4"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <FormError error={state.error} />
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
      <div>
        <Button type="submit" variant="outline" disabled={pending || !form.formState.isDirty}>
          {pending ? t("common.loading") : t("team.actions.changeRole")}
        </Button>
      </div>
    </form>
  );
}
