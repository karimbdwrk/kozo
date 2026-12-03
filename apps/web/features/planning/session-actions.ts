"use server";

import {
  addDays,
  buildSessionIntervals,
  createSessionSchema,
  halfDaysSchema,
  isIsoDate,
  localToUtcIso,
  updateSessionSchema,
  type CreateSessionInput,
  type SessionInterval,
} from "@kozo/shared";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, requireCentre, type CentreContext } from "@/features/centres/queries";
import { myMembershipIds } from "@/features/dashboard/trainer-queries";
import { createClient } from "@/lib/supabase/server";

import { planningAccess } from "./access";
import { getPlanningSettings, listSessionsInRange, type CalendarSession } from "./session-queries";

// Mutations on cours (table `sessions`). Each action: authorize (centre,
// MFA, planning module and permission), validate (zod), then write AS THE
// USER so RLS and the exclusion constraints check again.

type PostgresError = { code?: string; message?: string };
type ConflictKind = "room" | "trainer" | "cohort";

const CONFLICT_KEYS: Record<ConflictKind, string> = {
  room: "planning.sessions.errors.roomConflict",
  trainer: "planning.sessions.errors.trainerConflict",
  cohort: "planning.sessions.errors.cohortConflict",
};

function conflictKind(error: PostgresError): ConflictKind | null {
  if (error.code !== "23P01") return null;
  const message = error.message ?? "";
  if (message.includes("sessions_no_room_overlap")) return "room";
  if (message.includes("sessions_no_trainer_overlap")) return "trainer";
  return "cohort";
}

function fromDatabaseError(error: PostgresError): ActionState {
  const message = error.message ?? "";
  if (error.code === "23514") {
    if (message.includes("session_module_not_in_training")) {
      return {
        error: null,
        fieldErrors: { moduleId: "planning.sessions.errors.moduleNotInTraining" },
      };
    }
    if (message.includes("session_trainer_invalid")) {
      return {
        error: null,
        fieldErrors: { trainerMembershipId: "planning.sessions.errors.trainerInvalid" },
      };
    }
  }
  if (error.code === "23503") return { error: "planning.errors.notFound" };
  if (error.code === "42501") return { error: "common.forbidden" };
  console.error("session write failed", { code: error.code });
  return { error: "common.genericError" };
}

const idSchema = z.uuid();

async function authorize(
  orgSlug: string,
  action: "read" | "create" | "update",
  ids: string[],
): Promise<CentreContext | null> {
  const centre = await requireCentre(orgSlug);
  if (!can(centre, "planning", action)) return null;
  if (!ids.every((id) => idSchema.safeParse(id).success)) return null;
  return centre;
}

const planningPath = (orgSlug: string) => `/${orgSlug}/planning`;

// The first of our intervals that overlaps a planned cours using the same
// room / trainer / cohort: tells the user which date is taken.
async function findConflictDate(
  organizationId: string,
  kind: ConflictKind,
  input: Pick<CreateSessionInput, "roomId" | "trainerMembershipId" | "cohortId">,
  intervals: SessionInterval[],
  excludeId?: string,
): Promise<string | null> {
  const column =
    kind === "room" ? "room_id" : kind === "trainer" ? "trainer_membership_id" : "cohort_id";
  const value =
    kind === "room"
      ? input.roomId
      : kind === "trainer"
        ? input.trainerMembershipId
        : input.cohortId;
  const first = intervals[0];
  const last = intervals.at(-1);
  if (!value || !first || !last) return null;

  const supabase = await createClient();
  let query = supabase
    .from("sessions")
    .select("starts_at, ends_at")
    .eq("organization_id", organizationId)
    .eq("status", "planned")
    .eq(column, value)
    .lt("starts_at", last.endsAt)
    .gt("ends_at", first.startsAt);
  if (excludeId) query = query.neq("id", excludeId);
  const { data } = await query.limit(1000);

  const taken = data ?? [];
  const hit = intervals.find((i) =>
    taken.some(
      (s) =>
        Date.parse(s.starts_at) < Date.parse(i.endsAt) &&
        Date.parse(s.ends_at) > Date.parse(i.startsAt),
    ),
  );
  return hit?.date ?? null;
}

async function conflictState(
  organizationId: string,
  error: PostgresError,
  input: Pick<CreateSessionInput, "roomId" | "trainerMembershipId" | "cohortId">,
  intervals: SessionInterval[],
  excludeId?: string,
): Promise<ActionState | null> {
  const kind = conflictKind(error);
  if (!kind) return null;
  const date = await findConflictDate(organizationId, kind, input, intervals, excludeId);
  // The date is returned as data; the form puts it in the message.
  return { error: CONFLICT_KEYS[kind], ...(date ? { data: { conflictDate: date } } : {}) };
}

function detailsRow(input: CreateSessionInput | z.output<typeof updateSessionSchema>) {
  return {
    cohort_id: input.cohortId,
    module_id: input.moduleId,
    trainer_membership_id: input.trainerMembershipId,
    modality: input.modality,
    room_id: input.roomId,
    // The campus follows the room (database trigger); none for remote cours.
    campus_id: null,
    visio_url: input.visioUrl,
    notes: input.notes,
  };
}

function withoutCohort<T extends { cohort_id: string }>(row: T): Omit<T, "cohort_id"> {
  const { cohort_id: _cohortId, ...rest } = row;
  return rest;
}

export async function createSessions(
  orgSlug: string,
  _prev: ActionState,
  raw: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create", []);
  if (!centre) return { error: "common.forbidden" };

  const parsed = createSessionSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);
  const input = parsed.data;

  const settings = await getPlanningSettings(centre.organization.id);
  const intervals = buildSessionIntervals(input, settings.halfDays, settings.timeZone);
  // Cours created together share a series id (to manage them as a whole later).
  const seriesId = intervals.length > 1 ? randomUUID() : null;

  const supabase = await createClient();
  // One statement: all the cours are created, or none (atomic).
  const { error } = await supabase.from("sessions").insert(
    intervals.map((interval) => ({
      organization_id: centre.organization.id,
      ...detailsRow(input),
      starts_at: interval.startsAt,
      ends_at: interval.endsAt,
      series_id: seriesId,
    })),
  );
  if (error) {
    return (
      (await conflictState(centre.organization.id, error, input, intervals)) ??
      fromDatabaseError(error)
    );
  }

  redirect(
    `${planningPath(orgSlug)}?notice=${intervals.length > 1 ? "createdMany" : "created"}&date=${input.date}`,
  );
}

export async function updateSession(
  orgSlug: string,
  sessionId: string,
  _prev: ActionState,
  raw: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update", [sessionId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = updateSessionSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);
  const input = parsed.data;

  const { timeZone } = await getPlanningSettings(centre.organization.id);
  const interval: SessionInterval = {
    date: input.date,
    startsAt: localToUtcIso(input.date, input.startTime, timeZone),
    endsAt: localToUtcIso(input.date, input.endTime, timeZone),
  };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    // The group of a cours never changes (its attendance belongs to it).
    .update({
      ...withoutCohort(detailsRow(input)),
      starts_at: interval.startsAt,
      ends_at: interval.endsAt,
    })
    .eq("organization_id", centre.organization.id)
    .eq("id", sessionId)
    .select("id");
  if (error) {
    return (
      (await conflictState(centre.organization.id, error, input, [interval], sessionId)) ??
      fromDatabaseError(error)
    );
  }
  if (data.length === 0) return { error: "planning.errors.notFound" };

  redirect(`${planningPath(orgSlug)}?notice=updated&date=${input.date}`);
}

// Cancelling keeps the cours (history, attendance later) and frees the slot.
// Restoring fails if the slot was taken in the meantime.
export async function setSessionCancelled(
  orgSlug: string,
  sessionId: string,
  cancelled: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update", [sessionId]);
  if (!centre) redirect(`${planningPath(orgSlug)}?error=forbidden`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("sessions")
    .update({ status: cancelled ? "cancelled" : "planned" })
    .eq("organization_id", centre.organization.id)
    .eq("id", sessionId);
  const detail = `${planningPath(orgSlug)}/${sessionId}`;
  if (error) {
    if (error.code === "23P01") redirect(`${detail}?error=restoreConflict`);
    console.error("session status change failed", { code: error.code });
    redirect(`${detail}?error=generic`);
  }
  redirect(`${detail}?notice=${cancelled ? "cancelled" : "restored"}`);
}

// ---------------------------------------------------------------------------
// Calendar data (called by the client calendar when the visible range changes)
// ---------------------------------------------------------------------------

const rangeSchema = z
  .object({
    // Local dates of the visible range, end exclusive.
    from: z.string().refine(isIsoDate),
    to: z.string().refine(isIsoDate),
    cohortId: z.uuid().optional(),
    trainerId: z.uuid().optional(),
    roomId: z.uuid().optional(),
  })
  // A month view shows 6 weeks: refuse anything much larger.
  .refine((v) => v.from < v.to && v.to <= addDays(v.from, 62));

export async function fetchCalendarSessions(
  orgSlug: string,
  raw: unknown,
): Promise<{ sessions: CalendarSession[] } | { error: string }> {
  const centre = await requireCentre(orgSlug);
  const access = planningAccess(centre);
  if (!access) return { error: "common.forbidden" };
  const parsed = rangeSchema.safeParse(raw);
  if (!parsed.success) return { error: "common.genericError" };

  const { timeZone } = await getPlanningSettings(centre.organization.id);
  const { from, to, ...requested } = parsed.data;
  // A trainer only gets the cours they teach, whatever the request says.
  const filters =
    access === "team" ? requested : { trainerIds: await myMembershipIds(centre.organization.id) };
  const sessions = await listSessionsInRange(
    centre.organization.id,
    localToUtcIso(from, "00:00", timeZone),
    localToUtcIso(to, "00:00", timeZone),
    filters,
    timeZone,
  );
  return sessions === null ? { error: "common.genericError" } : { sessions };
}

// ---------------------------------------------------------------------------
// Half-day hours of the centre
// ---------------------------------------------------------------------------

export async function updateHalfDays(
  orgSlug: string,
  _prev: ActionState,
  raw: unknown,
): Promise<ActionState> {
  const centre = await requireCentre(orgSlug);
  if (!can(centre, "settings", "update")) return { error: "common.forbidden" };

  const parsed = halfDaysSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_settings")
    .update({
      morning_starts_at: parsed.data.morningStart,
      morning_ends_at: parsed.data.morningEnd,
      afternoon_starts_at: parsed.data.afternoonStart,
      afternoon_ends_at: parsed.data.afternoonEnd,
    })
    .eq("organization_id", centre.organization.id)
    .select("organization_id");
  if (error) {
    if (error.code === "23514")
      return { error: null, fieldErrors: { afternoonEnd: "planning.settings.errors.order" } };
    if (error.code === "42501") return { error: "common.forbidden" };
    console.error("half-days update failed", { code: error.code });
    return { error: "common.genericError" };
  }
  if (data.length === 0) return { error: "common.forbidden" };

  redirect(`/${orgSlug}/settings?notice=saved`);
}
