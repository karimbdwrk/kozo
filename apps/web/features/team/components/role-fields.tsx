"use client";

import type { ComponentProps } from "react";

import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

import type { RoleOption, ScopeOption } from "../queries";
import { roleLabel } from "../role-label";

const SELECT_CLASS =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

type SelectFieldProps = ComponentProps<"select"> & {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
};

export function SelectField({ id, label, error, hint, children, ...props }: SelectFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className={SELECT_CLASS}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        {...props}
      >
        {children}
      </select>
      {hint ? (
        <p id={hintId} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-destructive text-sm">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}

const KIND_ORDER = ["staff", "trainer", "learner", "company", "funder"] as const;

// Role select grouped by kind, plus the company / funder select when the
// chosen role needs one. Company and funder roles are hidden when the centre
// has none to attach them to.
export function RoleFields({
  roles,
  companies,
  funders,
  roleId,
  roleProps,
  companyProps,
  funderProps,
  errors,
}: {
  roles: RoleOption[];
  companies: ScopeOption[];
  funders: ScopeOption[];
  roleId: string;
  roleProps: ComponentProps<"select">;
  companyProps: ComponentProps<"select">;
  funderProps: ComponentProps<"select">;
  errors: {
    roleId?: string | undefined;
    companyId?: string | undefined;
    funderId?: string | undefined;
  };
}) {
  const available = roles.filter(
    (r) =>
      (r.kind !== "company" || companies.length > 0) && (r.kind !== "funder" || funders.length > 0),
  );
  const kind = roles.find((r) => r.id === roleId)?.kind;

  return (
    <>
      <SelectField id="roleId" label={t("team.fields.role")} error={errors.roleId} {...roleProps}>
        <option value="">{t("team.fields.rolePlaceholder")}</option>
        {KIND_ORDER.map((k) => {
          const group = available.filter((r) => r.kind === k);
          if (group.length === 0) return null;
          return (
            <optgroup key={k} label={t(`team.kinds.${k}`)}>
              {group.map((r) => (
                <option key={r.id} value={r.id}>
                  {roleLabel(r)}
                </option>
              ))}
            </optgroup>
          );
        })}
      </SelectField>

      {kind === "company" ? (
        <SelectField
          id="companyId"
          label={t("team.fields.company")}
          error={errors.companyId}
          {...companyProps}
        >
          <option value="">{t("team.fields.companyPlaceholder")}</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      ) : null}

      {kind === "funder" ? (
        <SelectField
          id="funderId"
          label={t("team.fields.funder")}
          error={errors.funderId}
          {...funderProps}
        >
          <option value="">{t("team.fields.funderPlaceholder")}</option>
          {funders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </SelectField>
      ) : null}
    </>
  );
}
