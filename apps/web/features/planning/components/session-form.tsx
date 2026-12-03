"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createSessionSchema,
  updateSessionSchema,
  type CreateSessionFormValues,
  type CreateSessionInput,
  type HalfDays,
  type UpdateSessionFormValues,
} from "@kozo/shared";
import { useForm, useWatch, type UseFormRegister } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { FormField } from "@/features/auth/components/form-field";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { SelectField } from "@/features/team/components/role-fields";
import { t, type MessageKey } from "@/lib/i18n";

import type { SessionFormOptions } from "../session-queries";
import { formatDay } from "./page-messages";
import { TextAreaField } from "./text-area-field";

type Action = (prev: ActionState, input: unknown) => Promise<ActionState>;

type CommonProps = {
  action: Action;
  options: SessionFormOptions;
  halfDays: HalfDays;
  submitLabel: MessageKey;
};

// Creation: half-day / full-day / custom slot and weekly repetition.
// Edition: explicit times for this one cours.
type SessionFormProps =
  | (CommonProps & { mode: "create"; defaultValues: CreateSessionFormValues })
  | (CommonProps & { mode: "edit"; defaultValues: UpdateSessionFormValues });

// Both value shapes share these fields; the extra creation fields are only
// registered in create mode.
type AnyValues = CreateSessionFormValues;

function ConflictAlert({ state }: { state: ActionState }) {
  if (!state.error?.startsWith("planning.sessions.errors.") || !state.error.endsWith("Conflict")) {
    return <FormError error={state.error} />;
  }
  const date = state.data?.conflictDate;
  const message = date
    ? `${t(state.error)} ${t("planning.sessions.errors.conflictOn").replace("{date}", formatDay(date))}`
    : t(state.error);
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function RadioGroup({
  legend,
  name,
  choices,
  register,
}: {
  legend: string;
  name: "modality" | "slot" | "repeat";
  choices: { value: string; label: string }[];
  register: UseFormRegister<AnyValues>;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {choices.map((choice) => (
          <label key={choice.value} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              value={choice.value}
              className="accent-primary size-4"
              {...register(name)}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SessionForm(props: SessionFormProps) {
  const { action, options, halfDays, submitLabel, mode } = props;
  const { state, submit, pending } = useServerAction(action);
  // The values are re-validated on the server: only client checks matter here.
  const form = useForm<AnyValues, unknown, CreateSessionInput>({
    resolver: zodResolver(
      (mode === "create" ? createSessionSchema : updateSessionSchema) as typeof createSessionSchema,
    ),
    defaultValues: props.defaultValues as AnyValues,
  });
  const errors = form.formState.errors;
  const fieldError = (name: keyof AnyValues) => errors[name]?.message ?? state.fieldErrors?.[name];

  const [cohortId, modality, slot, repeat, roomId] = useWatch({
    control: form.control,
    name: ["cohortId", "modality", "slot", "repeat", "roomId"],
  });
  const cohort = options.cohorts.find((c) => c.id === cohortId);
  const modules = cohort ? options.modules.filter((m) => m.trainingId === cohort.trainingId) : [];

  // Rooms grouped by campus, the group's usual campus first.
  const campuses = [
    ...new Map(options.rooms.map((r) => [r.campusId, r.campusName])).entries(),
  ].sort(([a], [b]) =>
    a === cohort?.defaultCampusId ? -1 : b === cohort?.defaultCampusId ? 1 : 0,
  );

  // Trainers of the cours's campus (room, else the group's usual campus) first.
  const campusId =
    (modality === "remote" ? null : options.rooms.find((r) => r.id === roomId)?.campusId) ??
    cohort?.defaultCampusId ??
    null;
  const campusName = options.rooms.find((r) => r.campusId === campusId)?.campusName;
  const campusTrainers = campusId
    ? options.trainers.filter((tr) => tr.campusIds.includes(campusId))
    : [];
  const otherTrainers = options.trainers.filter((tr) => !campusTrainers.includes(tr));
  const trainerOption = (tr: SessionFormOptions["trainers"][number]) => (
    <option key={tr.membershipId} value={tr.membershipId}>
      {tr.label}
    </option>
  );

  const range = (start: string, end: string) =>
    `${start.replace(":", " h ")} – ${end.replace(":", " h ")}`;

  return (
    <form
      noValidate
      className="grid max-w-2xl gap-6"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <ConflictAlert state={state} />

      {mode === "edit" ? (
        // The group of a cours is fixed (its attendance belongs to it).
        <div className="grid gap-1">
          <p className="text-sm font-medium">{t("planning.sessions.fields.cohort")}</p>
          <p>{cohort?.name}</p>
        </div>
      ) : (
        <SelectField
          id="cohortId"
          label={t("planning.sessions.fields.cohort")}
          error={fieldError("cohortId")}
          {...form.register("cohortId", {
            // A module of another training would be refused: reset it.
            onChange: () => form.setValue("moduleId", ""),
          })}
        >
          <option value="">{t("planning.sessions.fields.cohortPlaceholder")}</option>
          {options.cohorts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <SelectField
          id="moduleId"
          label={t("planning.sessions.fields.module")}
          hint={cohort ? undefined : t("planning.sessions.fields.moduleHint")}
          error={fieldError("moduleId")}
          disabled={!cohort}
          {...form.register("moduleId")}
        >
          <option value="">{t("planning.sessions.fields.noModule")}</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="trainerMembershipId"
          label={t("planning.sessions.fields.trainer")}
          hint={
            options.trainers.length === 0 ? t("planning.sessions.fields.noTrainerYet") : undefined
          }
          error={fieldError("trainerMembershipId")}
          {...form.register("trainerMembershipId")}
        >
          <option value="">{t("planning.sessions.fields.noTrainer")}</option>
          {campusTrainers.length > 0 ? (
            <>
              <optgroup
                label={t("planning.sessions.fields.campusTrainers").replace(
                  "{campus}",
                  campusName ?? "",
                )}
              >
                {campusTrainers.map(trainerOption)}
              </optgroup>
              {otherTrainers.length > 0 ? (
                <optgroup label={t("planning.sessions.fields.otherTrainers")}>
                  {otherTrainers.map(trainerOption)}
                </optgroup>
              ) : null}
            </>
          ) : (
            options.trainers.map(trainerOption)
          )}
        </SelectField>
      </div>

      <FormField
        id="date"
        type="date"
        label={t("planning.sessions.fields.date")}
        error={fieldError("date")}
        {...form.register("date")}
      />

      {mode === "create" ? (
        <RadioGroup
          legend={t("planning.sessions.fields.slot")}
          name="slot"
          register={form.register}
          choices={[
            {
              value: "morning",
              label: `${t("planning.sessions.slots.morning")} (${range(halfDays.morningStart, halfDays.morningEnd)})`,
            },
            {
              value: "afternoon",
              label: `${t("planning.sessions.slots.afternoon")} (${range(halfDays.afternoonStart, halfDays.afternoonEnd)})`,
            },
            { value: "full_day", label: t("planning.sessions.slots.fullDay") },
            { value: "custom", label: t("planning.sessions.slots.custom") },
          ]}
        />
      ) : null}
      {mode === "create" && slot === "full_day" ? (
        <p className="text-muted-foreground -mt-4 text-sm">
          {t("planning.sessions.fields.fullDayHint")}
        </p>
      ) : null}

      {mode === "edit" || slot === "custom" ? (
        <div className="grid gap-6 sm:grid-cols-2">
          <FormField
            id="startTime"
            type="time"
            step={300}
            label={t("planning.sessions.fields.startTime")}
            error={fieldError("startTime")}
            {...form.register("startTime")}
          />
          <FormField
            id="endTime"
            type="time"
            step={300}
            label={t("planning.sessions.fields.endTime")}
            error={fieldError("endTime")}
            {...form.register("endTime")}
          />
        </div>
      ) : null}

      {mode === "create" ? (
        <div className="grid gap-4">
          <RadioGroup
            legend={t("planning.sessions.fields.repeat")}
            name="repeat"
            register={form.register}
            choices={[
              { value: "none", label: t("planning.sessions.repeat.none") },
              { value: "weekly", label: t("planning.sessions.repeat.weekly") },
            ]}
          />
          {repeat === "weekly" ? (
            <FormField
              id="repeatUntil"
              type="date"
              label={t("planning.sessions.fields.repeatUntil")}
              hint={t("planning.sessions.fields.repeatUntilHint")}
              error={fieldError("repeatUntil")}
              {...form.register("repeatUntil")}
            />
          ) : null}
        </div>
      ) : null}

      <RadioGroup
        legend={t("planning.sessions.fields.modality")}
        name="modality"
        register={form.register}
        choices={[
          { value: "on_site", label: t("planning.sessions.modality.onSite") },
          { value: "remote", label: t("planning.sessions.modality.remote") },
        ]}
      />
      {modality === "remote" ? (
        <FormField
          id="visioUrl"
          type="url"
          inputMode="url"
          placeholder="https://"
          label={t("planning.sessions.fields.visioUrl")}
          hint={t("planning.sessions.fields.visioUrlHint")}
          error={fieldError("visioUrl")}
          {...form.register("visioUrl")}
        />
      ) : (
        <SelectField
          id="roomId"
          label={t("planning.sessions.fields.room")}
          hint={options.rooms.length === 0 ? t("planning.sessions.fields.noRoomYet") : undefined}
          error={fieldError("roomId")}
          {...form.register("roomId")}
        >
          <option value="">{t("planning.sessions.fields.noRoom")}</option>
          {campuses.map(([campusId, campusName]) => (
            <optgroup key={campusId} label={campusName}>
              {options.rooms
                .filter((r) => r.campusId === campusId)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </SelectField>
      )}

      <TextAreaField
        id="notes"
        rows={3}
        label={t("planning.sessions.fields.notes")}
        error={fieldError("notes")}
        {...form.register("notes")}
      />

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t(submitLabel)}
        </Button>
      </div>
    </form>
  );
}
