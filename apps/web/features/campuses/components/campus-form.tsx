"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  campusSchema,
  type AddressSuggestion,
  type CampusFormValues,
  type CampusInput,
} from "@kozo/shared";
import { useState, useTransition, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t, type MessageKey } from "@/lib/i18n";

import { AddressAutocomplete } from "./address-autocomplete";

type CampusFormProps = {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  suggestPosition: (input: unknown) => Promise<ActionState>;
  defaultValues: CampusFormValues;
  submitLabel: MessageKey;
};

const ADDRESS_FIELDS = ["addressLine1", "postalCode", "city"] as const;

export function CampusForm({
  action,
  suggestPosition,
  defaultValues,
  submitLabel,
}: CampusFormProps) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<CampusFormValues, unknown, CampusInput>({
    resolver: zodResolver(campusSchema),
    defaultValues,
  });
  const errors = form.formState.errors;
  const fieldError = (name: keyof CampusFormValues) =>
    errors[name]?.message ?? state.fieldErrors?.[name];

  const [positionError, setPositionError] = useState<string | null>(null);
  const [locating, startLocating] = useTransition();

  // A changed address invalidates the position: it is recomputed on save.
  const registerAddress = (name: (typeof ADDRESS_FIELDS)[number]) => {
    const field = form.register(name);
    return {
      ...field,
      onChange: async (event: ChangeEvent<HTMLInputElement>) => {
        await field.onChange(event);
        form.setValue("latitude", "");
        form.setValue("longitude", "");
      },
    };
  };

  // A picked suggestion is an exact address: it fills every field and the position.
  const selectAddress = (suggestion: AddressSuggestion) => {
    const options = { shouldDirty: true, shouldValidate: true };
    form.setValue("addressLine1", suggestion.addressLine1, options);
    form.setValue("postalCode", suggestion.postalCode, options);
    form.setValue("city", suggestion.city, options);
    form.setValue("latitude", String(suggestion.latitude), options);
    form.setValue("longitude", String(suggestion.longitude), options);
    setPositionError(null);
  };

  const locate = () => {
    setPositionError(null);
    startLocating(async () => {
      const [addressLine1, postalCode, city] = form.getValues([...ADDRESS_FIELDS]);
      const result = await suggestPosition({ addressLine1, postalCode, city });
      const latitude = result.data?.latitude;
      const longitude = result.data?.longitude;
      if (result.error || !latitude || !longitude) {
        setPositionError(result.error ?? "campuses.errors.addressIncomplete");
        return;
      }
      form.setValue("latitude", latitude, { shouldDirty: true });
      form.setValue("longitude", longitude, { shouldDirty: true });
    });
  };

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
        label={t("campuses.fields.name")}
        hint={t("campuses.fields.nameHint")}
        error={fieldError("name")}
        {...form.register("name")}
      />

      <fieldset className="grid gap-4">
        <legend className="mb-2 font-medium">{t("campuses.sections.address")}</legend>
        <AddressAutocomplete
          id="addressLine1"
          label={t("campuses.fields.addressLine1")}
          error={fieldError("addressLine1")}
          inputProps={registerAddress("addressLine1")}
          onSelect={selectAddress}
        />
        <FormField
          id="addressLine2"
          autoComplete="address-line2"
          label={t("campuses.fields.addressLine2")}
          error={fieldError("addressLine2")}
          {...form.register("addressLine2")}
        />
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <FormField
            id="postalCode"
            autoComplete="postal-code"
            inputMode="numeric"
            maxLength={5}
            label={t("campuses.fields.postalCode")}
            error={fieldError("postalCode")}
            {...registerAddress("postalCode")}
          />
          <FormField
            id="city"
            autoComplete="address-level2"
            label={t("campuses.fields.city")}
            error={fieldError("city")}
            {...registerAddress("city")}
          />
        </div>
      </fieldset>

      <FormField
        id="siret"
        inputMode="numeric"
        label={t("campuses.fields.siret")}
        hint={t("campuses.fields.siretHint")}
        error={fieldError("siret")}
        {...form.register("siret")}
      />

      <fieldset className="grid gap-4">
        <legend className="mb-2 font-medium">{t("campuses.sections.attendance")}</legend>
        <p className="text-muted-foreground text-sm">{t("campuses.sections.attendanceHint")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="latitude"
            inputMode="decimal"
            label={t("campuses.fields.latitude")}
            error={fieldError("latitude")}
            {...form.register("latitude")}
          />
          <FormField
            id="longitude"
            inputMode="decimal"
            label={t("campuses.fields.longitude")}
            error={fieldError("longitude")}
            {...form.register("longitude")}
          />
        </div>
        <div className="grid gap-2">
          <Button type="button" variant="outline" onClick={locate} disabled={locating}>
            {locating ? t("common.loading") : t("campuses.actions.locate")}
          </Button>
          {positionError ? (
            <p role="alert" className="text-destructive text-sm">
              {t(positionError)}
            </p>
          ) : null}
        </div>
        <FormField
          id="attendanceRadius"
          inputMode="numeric"
          label={t("campuses.fields.attendanceRadius")}
          hint={t("campuses.fields.attendanceRadiusHint")}
          error={fieldError("attendanceRadius")}
          {...form.register("attendanceRadius")}
        />
      </fieldset>

      <Button type="submit" disabled={pending}>
        {pending ? t("common.loading") : t(submitLabel)}
      </Button>
    </form>
  );
}
