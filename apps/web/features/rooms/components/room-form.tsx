"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { roomSchema, type RoomFormValues, type RoomInput } from "@kozo/shared";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t, type MessageKey } from "@/lib/i18n";

type RoomFormProps = {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultValues: RoomFormValues;
  submitLabel: MessageKey;
};

export function RoomForm({ action, defaultValues, submitLabel }: RoomFormProps) {
  const { state, submit, pending } = useServerAction(action);
  const form = useForm<RoomFormValues, unknown, RoomInput>({
    resolver: zodResolver(roomSchema),
    defaultValues,
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      className="grid max-w-md gap-6"
      // Client validation first, then the raw values go to the server, which
      // validates them again with the same schema.
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <FormError error={state.error} />
      <FormField
        id="name"
        label={t("rooms.fields.name")}
        hint={t("rooms.fields.nameHint")}
        error={errors.name?.message ?? state.fieldErrors?.name}
        {...form.register("name")}
      />
      <FormField
        id="capacity"
        inputMode="numeric"
        label={t("rooms.fields.capacity")}
        hint={t("rooms.fields.capacityHint")}
        error={errors.capacity?.message ?? state.fieldErrors?.capacity}
        {...form.register("capacity")}
      />
      <div className="flex items-start gap-3">
        <input
          id="isAccessible"
          type="checkbox"
          className="accent-primary mt-1 size-4"
          aria-describedby="isAccessible-hint"
          {...form.register("isAccessible")}
        />
        <div className="grid gap-1">
          <label htmlFor="isAccessible" className="text-sm font-medium">
            {t("rooms.fields.isAccessible")}
          </label>
          <p id="isAccessible-hint" className="text-muted-foreground text-sm">
            {t("rooms.fields.isAccessibleHint")}
          </p>
        </div>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? t("common.loading") : t(submitLabel)}
      </Button>
    </form>
  );
}
