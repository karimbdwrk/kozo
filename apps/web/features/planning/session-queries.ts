import "server-only";

import {
  toLocalTime,
  utcToLocal,
  type Enums,
  type HalfDays,
  type UpdateSessionFormValues,
} from "@kozo/shared";

import { createClient } from "@/lib/supabase/server";

import { learnerLabel } from "./queries";

export type PlanningSettings = { timeZone: string; halfDays: HalfDays };

const DEFAULT_SETTINGS: PlanningSettings = {
  timeZone: "Europe/Paris",
  halfDays: {
    morningStart: "09:00",
    morningEnd: "12:30",
    afternoonStart: "13:30",
    afternoonEnd: "17:00",
  },
};

export async function getPlanningSettings(organizationId: string): Promise<PlanningSettings> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_settings")
    .select("timezone, morning_starts_at, morning_ends_at, afternoon_starts_at, afternoon_ends_at")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  return {
    timeZone: data.timezone,
    halfDays: {
      morningStart: toLocalTime(data.morning_starts_at),
      morningEnd: toLocalTime(data.morning_ends_at),
      afternoonStart: toLocalTime(data.afternoon_starts_at),
      afternoonEnd: toLocalTime(data.afternoon_ends_at),
    },
  };
}

export type SessionFormOptions = {
  cohorts: { id: string; name: string; trainingId: string; defaultCampusId: string | null }[];
  modules: { id: string; name: string; trainingId: string }[];
  // Only members with a trainer role, with the campuses where they teach.
  trainers: { membershipId: string; label: string; campusIds: string[] }[];
  rooms: { id: string; name: string; campusId: string; campusName: string }[];
};

// Choices offered by the cours form: active rows only.
export async function getSessionFormOptions(organizationId: string): Promise<SessionFormOptions> {
  const supabase = await createClient();
  const [cohorts, modules, trainers, rooms, campusTrainers] = await Promise.all([
    supabase
      .from("cohorts")
      .select("id, name, training_id, default_campus_id")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("name")
      .limit(1000),
    supabase
      .from("training_modules")
      .select("id, name, training_id")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("position")
      .order("name")
      .limit(5000),
    supabase
      .from("team_members")
      .select("id, first_name, last_name, email, role_kind")
      .eq("organization_id", organizationId)
      .eq("role_kind", "trainer")
      .eq("status", "active")
      .limit(2000),
    supabase
      .from("rooms")
      .select("id, name, campus_id, campuses!inner(name, archived_at)")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("name")
      .limit(2000),
    supabase
      .from("campus_trainers")
      .select("campus_id, membership_id")
      .eq("organization_id", organizationId)
      .limit(5000),
  ]);

  return {
    cohorts: (cohorts.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      trainingId: c.training_id,
      defaultCampusId: c.default_campus_id,
    })),
    modules: (modules.data ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      trainingId: m.training_id,
    })),
    trainers: (trainers.data ?? [])
      .filter((m): m is typeof m & { id: string } => m.id !== null)
      .map((m) => ({
        membershipId: m.id,
        label: learnerLabel({ firstName: m.first_name, lastName: m.last_name, email: m.email }),
        campusIds: (campusTrainers.data ?? [])
          .filter((link) => link.membership_id === m.id)
          .map((link) => link.campus_id),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "fr")),
    rooms: (rooms.data ?? [])
      .filter((r) => r.campuses.archived_at === null)
      .map((r) => ({ id: r.id, name: r.name, campusId: r.campus_id, campusName: r.campuses.name }))
      .sort((a, b) => a.campusName.localeCompare(b.campusName, "fr")),
  };
}

export type CalendarSession = {
  id: string;
  // Local wall times (no offset): the calendar displays them as is.
  start: string;
  end: string;
  status: Enums<"session_status">;
  modality: Enums<"session_modality">;
  cohortName: string;
  moduleName: string | null;
  roomName: string | null;
  trainerName: string | null;
};

const SESSION_COLUMNS =
  "id, cohort_id, module_id, trainer_membership_id, modality, campus_id, room_id, visio_url, starts_at, ends_at, status, series_id, notes, cohorts!inner(name, training_id), training_modules(name), rooms(name)";

export async function trainerNames(
  organizationId: string,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_members")
    .select("id, first_name, last_name, email")
    .eq("organization_id", organizationId)
    .in("id", ids);
  return new Map(
    (data ?? [])
      .filter((m): m is typeof m & { id: string } => m.id !== null)
      .map((m) => [
        m.id,
        [m.first_name, m.last_name].filter(Boolean).join(" ").trim() || (m.email ?? "—"),
      ]),
  );
}

export type SessionFilters = {
  cohortId?: string;
  trainerId?: string;
  roomId?: string;
  // Trainer view: only the cours taught by these memberships (the user's own).
  trainerIds?: string[];
};

// Cours overlapping [fromIso, toIso). Read AS THE USER (RLS).
export async function listSessionsInRange(
  organizationId: string,
  fromIso: string,
  toIso: string,
  filters: SessionFilters,
  timeZone: string,
): Promise<CalendarSession[] | null> {
  const supabase = await createClient();
  let query = supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("organization_id", organizationId)
    .lt("starts_at", toIso)
    .gt("ends_at", fromIso);
  if (filters.cohortId) query = query.eq("cohort_id", filters.cohortId);
  if (filters.trainerId) query = query.eq("trainer_membership_id", filters.trainerId);
  if (filters.roomId) query = query.eq("room_id", filters.roomId);
  if (filters.trainerIds) query = query.in("trainer_membership_id", filters.trainerIds);
  const { data, error } = await query.order("starts_at").limit(2000);
  if (error) return null;

  const names = await trainerNames(organizationId, [
    ...new Set(data.map((s) => s.trainer_membership_id).filter((id) => id !== null)),
  ]);
  const wall = (iso: string) => {
    const local = utcToLocal(iso, timeZone);
    return `${local.date}T${local.time}:00`;
  };

  return data.map((s) => ({
    id: s.id,
    start: wall(s.starts_at),
    end: wall(s.ends_at),
    status: s.status,
    modality: s.modality,
    cohortName: s.cohorts.name,
    moduleName: s.training_modules?.name ?? null,
    roomName: s.rooms?.name ?? null,
    trainerName: s.trainer_membership_id ? (names.get(s.trainer_membership_id) ?? null) : null,
  }));
}

export type SessionDetail = {
  id: string;
  trainerMembershipId: string | null;
  status: Enums<"session_status">;
  seriesId: string | null;
  cohortName: string;
  moduleName: string | null;
  roomName: string | null;
  trainerName: string | null;
  visioUrl: string | null;
  date: string;
  startTime: string;
  endTime: string;
  formValues: UpdateSessionFormValues;
};

export async function getSession(
  organizationId: string,
  sessionId: string,
  timeZone: string,
): Promise<SessionDetail | null> {
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", sessionId)
    .maybeSingle();
  if (!s) return null;

  const names = await trainerNames(
    organizationId,
    s.trainer_membership_id ? [s.trainer_membership_id] : [],
  );
  const start = utcToLocal(s.starts_at, timeZone);
  const end = utcToLocal(s.ends_at, timeZone);

  return {
    id: s.id,
    trainerMembershipId: s.trainer_membership_id,
    status: s.status,
    seriesId: s.series_id,
    cohortName: s.cohorts.name,
    moduleName: s.training_modules?.name ?? null,
    roomName: s.rooms?.name ?? null,
    trainerName: s.trainer_membership_id ? (names.get(s.trainer_membership_id) ?? null) : null,
    visioUrl: s.visio_url,
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    formValues: {
      cohortId: s.cohort_id,
      moduleId: s.module_id ?? "",
      trainerMembershipId: s.trainer_membership_id ?? "",
      modality: s.modality,
      roomId: s.room_id ?? "",
      visioUrl: s.visio_url ?? "",
      notes: s.notes ?? "",
      date: start.date,
      startTime: start.time,
      // A cours ending at midnight is shown ending at 23:59 the same day.
      endTime: end.date === start.date ? end.time : "23:59",
    },
  };
}
