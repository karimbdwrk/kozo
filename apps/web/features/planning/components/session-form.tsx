"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createSessionSchema,
  isIsoDate,
  updateSessionSchema,
  type CreateSessionFormValues,
  type CreateSessionInput,
  type HalfDays,
  type UpdateSessionFormValues,
} from "@kozo/shared";
import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useForm, useWatch, type UseFormRegister } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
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
  // Create page only: a "Cancel" link back to the calendar.
  cancelHref?: string;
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

// One group of the form, like a section of the system settings: a small
// heading above, the fields in a single card below.
function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="text-muted-foreground px-1 text-sm font-medium">
        {title}
      </h2>
      <div className="bg-card ring-foreground/10 grid gap-5 rounded-xl p-4 ring-1 sm:p-5">
        {children}
      </div>
    </section>
  );
}

// Radio buttons drawn as tiles: the chosen one is outlined and ticked (not
// colour alone). Arrow keys move between them, as with any radio group.
// Pressing is instant (colour only, nothing moves).
function ChoiceTiles({
  legend,
  name,
  choices,
  register,
  columns = 2,
}: {
  legend: string;
  name: "modality" | "slot" | "repeat";
  choices: { value: string; label: string; detail?: string }[];
  register: UseFormRegister<AnyValues>;
  columns?: 2 | 4;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={`grid grid-cols-2 gap-2 ${columns === 4 ? "sm:grid-cols-4" : ""}`}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="group bg-background ring-foreground/15 has-[:checked]:ring-foreground has-[:focus-visible]:outline-ring/60 hover:bg-muted/50 active:bg-muted relative grid cursor-pointer gap-0.5 rounded-lg px-3 py-2.5 ring-1 transition-colors duration-150 select-none active:duration-0 has-[:checked]:ring-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          >
            <input type="radio" value={choice.value} className="sr-only" {...register(name)} />
            <span className="pr-5 text-sm font-medium">{choice.label}</span>
            {choice.detail ? (
              <span className="text-muted-foreground text-xs tabular-nums">{choice.detail}</span>
            ) : null}
            <Check
              aria-hidden
              className="absolute top-2.5 right-2.5 size-4 opacity-0 group-has-[:checked]:opacity-100"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

// "mercredi 6 janvier 2027", from a calendar date (no time zone).
function formatLongDay(isoDate: string): string | null {
  if (!isIsoDate(isoDate)) return null;
  const [year, month, day] = isoDate.split("-").map(Number) as [number, number, number];
  return longDay.format(new Date(Date.UTC(year, month - 1, day)));
}

// "9 h", "12 h 30" (French style, no leading zero).
function hour(time: string): string {
  const [h = "", m = ""] = time.split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

export function SessionForm(props: SessionFormProps) {
  const { action, options, halfDays, submitLabel, mode, cancelHref } = props;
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

  const [cohortId, modality, slot, repeat, roomId, date, startTime, endTime, repeatUntil] =
    useWatch({
      control: form.control,
      name: [
        "cohortId",
        "modality",
        "slot",
        "repeat",
        "roomId",
        "date",
        "startTime",
        "endTime",
        "repeatUntil",
      ],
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

  const range = (start: string, end: string) => `${hour(start)} – ${hour(end)}`;

  // The live recap at the bottom of the create form: what will be planned.
  const fromTo = (start: string, end: string) =>
    t("planning.sessions.summary.range")
      .replace("{start}", hour(start))
      .replace("{end}", hour(end));
  const day = formatLongDay(date);
  const when =
    slot === "morning"
      ? fromTo(halfDays.morningStart, halfDays.morningEnd)
      : slot === "afternoon"
        ? fromTo(halfDays.afternoonStart, halfDays.afternoonEnd)
        : slot === "full_day"
          ? t("planning.sessions.summary.fullDay")
          : startTime && endTime && startTime < endTime
            ? fromTo(startTime, endTime)
            : null;
  const until = repeat === "weekly" ? formatLongDay(repeatUntil ?? "") : null;
  const summary = day ? [day, when].filter(Boolean).join(", ") : null;
  const repetition =
    repeat === "weekly"
      ? until
        ? t("planning.sessions.summary.weekly").replace("{date}", until)
        : t("planning.sessions.summary.weeklyNoEnd")
      : null;

  const create = mode === "create";

  return (
    <form
      noValidate
      className="grid max-w-2xl gap-8"
      onSubmit={form.handleSubmit(() => submit(form.getValues()))}
    >
      <ConflictAlert state={state} />

      <Group id="session-what" title={t("planning.sessions.groups.what")}>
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

        <div className="grid gap-5 sm:grid-cols-2">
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
      </Group>

      <Group id="session-when" title={t("planning.sessions.groups.when")}>
        <div className="sm:max-w-60">
          <FormField
            id="date"
            type="date"
            label={t("planning.sessions.fields.date")}
            error={fieldError("date")}
            {...form.register("date")}
          />
        </div>

        {create ? (
          <div className="grid gap-2">
            <ChoiceTiles
              legend={t("planning.sessions.fields.slot")}
              name="slot"
              register={form.register}
              columns={4}
              choices={[
                {
                  value: "morning",
                  label: t("planning.sessions.slots.morning"),
                  detail: range(halfDays.morningStart, halfDays.morningEnd),
                },
                {
                  value: "afternoon",
                  label: t("planning.sessions.slots.afternoon"),
                  detail: range(halfDays.afternoonStart, halfDays.afternoonEnd),
                },
                {
                  value: "full_day",
                  label: t("planning.sessions.slots.fullDay"),
                  detail: range(halfDays.morningStart, halfDays.afternoonEnd),
                },
                { value: "custom", label: t("planning.sessions.slots.custom") },
              ]}
            />
            {slot === "full_day" ? (
              <p className="text-muted-foreground text-sm">
                {t("planning.sessions.fields.fullDayHint")}
              </p>
            ) : null}
          </div>
        ) : null}

        {mode === "edit" || slot === "custom" ? (
          <div className="grid grid-cols-2 gap-5 sm:max-w-md">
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

        {create ? (
          <div className="grid gap-4">
            <ChoiceTiles
              legend={t("planning.sessions.fields.repeat")}
              name="repeat"
              register={form.register}
              choices={[
                { value: "none", label: t("planning.sessions.repeat.none") },
                { value: "weekly", label: t("planning.sessions.repeat.weekly") },
              ]}
            />
            {repeat === "weekly" ? (
              <div className="sm:max-w-60">
                <FormField
                  id="repeatUntil"
                  type="date"
                  label={t("planning.sessions.fields.repeatUntil")}
                  hint={t("planning.sessions.fields.repeatUntilHint")}
                  error={fieldError("repeatUntil")}
                  {...form.register("repeatUntil")}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </Group>

      <Group id="session-where" title={t("planning.sessions.groups.where")}>
        <ChoiceTiles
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
      </Group>

      <Group id="session-notes" title={t("planning.sessions.groups.notes")}>
        <TextAreaField
          id="notes"
          rows={3}
          label={t("planning.sessions.fields.notes")}
          error={fieldError("notes")}
          {...form.register("notes")}
        />
      </Group>

      {create ? (
        // A bar the page scrolls under, so the recap and the button stay in
        // reach on a long form; solid when less transparency is asked.
        <div className="bg-background/80 border-foreground/10 [@media(prefers-contrast:more)]:bg-background [@media(prefers-reduced-transparency:reduce)]:bg-background sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t px-4 py-3 backdrop-blur-xl backdrop-saturate-150 sm:mx-0 sm:rounded-xl sm:border sm:px-4 [@media(prefers-contrast:more)]:backdrop-blur-none [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none">
          <div className="grid min-w-0 gap-0.5 text-sm" aria-live="polite">
            <p className="sr-only">{t("planning.sessions.summary.label")}</p>
            <p className="font-medium first-letter:uppercase">
              {summary ?? (
                <span className="text-muted-foreground font-normal">
                  {t("planning.sessions.summary.noDate")}
                </span>
              )}
            </p>
            {repetition ? <p className="text-muted-foreground">{repetition}</p> : null}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {cancelHref ? (
              <Link href={cancelHref} className={buttonVariants({ variant: "ghost" })}>
                {t("planning.sessions.actions.back")}
              </Link>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? t("common.loading") : t(submitLabel)}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? t("common.loading") : t(submitLabel)}
          </Button>
        </div>
      )}
    </form>
  );
}
