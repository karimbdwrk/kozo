"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

export function AttendanceSettingsForm({
  action,
  defaultGeolocation,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  defaultGeolocation: boolean;
}) {
  const { state, submit, pending } = useServerAction(action);
  const [geolocation, setGeolocation] = useState(defaultGeolocation);

  return (
    <form
      noValidate
      className="grid max-w-xl gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit({ geolocation });
      }}
    >
      <FormError error={state.error} />
      <div className="flex items-start gap-3">
        <input
          id="attendance-geolocation"
          type="checkbox"
          className="mt-1 size-4"
          checked={geolocation}
          onChange={(event) => setGeolocation(event.target.checked)}
          aria-describedby="attendance-geolocation-hint"
        />
        <div className="grid gap-1">
          <label htmlFor="attendance-geolocation" className="font-medium">
            {t("attendance.settings.geolocationLabel")}
          </label>
          <p id="attendance-geolocation-hint" className="text-muted-foreground text-sm">
            {t("attendance.settings.geolocationHint")}
          </p>
        </div>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t("planning.actions.save")}
        </Button>
      </div>
    </form>
  );
}
