import "server-only";

import { addDays, localToUtcIso, mondayOf, utcToLocal, type LocalDate } from "@kozo/shared";

import { trainerNames } from "@/features/planning/session-queries";
import { createClient } from "@/lib/supabase/server";

import {
  ongoingCohorts,
  type StatCohort,
  type StatEnrolment,
  type StatSession,
} from "./staff-stats";

// Weeks shown by the chart: 9 past weeks, this one and 2 to come.
export const CHART_WEEKS = 12;
export const CHART_PAST_WEEKS = 9;

export type DashboardSession = StatSession & {
  cohortName: string;
  moduleName: string | null;
  roomName: string | null;
  trainerName: string | null;
};

export type DashboardCohort = StatCohort & {
  name: string;
  trainingId: string;
  trainingName: string;
};

export type StaffDashboardData = {
  today: LocalDate;
  nowIso: string;
  firstMonday: LocalDate;
  cohorts: DashboardCohort[];
  enrolments: StatEnrolment[];
  // Cours from the first chart week to the end of the last one.
  sessions: DashboardSession[];
  // Held or planned cours of the running groups since they started (progress).
  runningSessions: StatSession[];
  // Planned hours of each training (sum of its active modules).
  trainingHours: ReadonlyMap<string, number>;
  // Learners with an attendance, per cours. Null: attendance not visible.
  presentBySession: ReadonlyMap<string, number> | null;
};

// Postgres returns "2027-01-11 08:00:00+00" style strings: compare instants
// only once normalised to the same ISO form.
const iso = (value: string) => new Date(value).toISOString();

const SESSION_COLUMNS =
  "id, cohort_id, trainer_membership_id, modality, room_id, starts_at, ends_at, status, cohorts!inner(name), training_modules(name), rooms(name)";

// Everything the centre dashboard needs, read AS THE USER: RLS limits it to
// this centre and to what the user's role may see.
export async function getStaffDashboard(
  organizationId: string,
  timeZone: string,
  { withAttendance }: { withAttendance: boolean },
): Promise<StaffDashboardData | null> {
  const now = new Date();
  const nowIso = now.toISOString();
  const today = utcToLocal(nowIso, timeZone).date;
  const firstMonday = addDays(mondayOf(today), -7 * CHART_PAST_WEEKS);
  const fromIso = localToUtcIso(firstMonday, "00:00", timeZone);
  const toIso = localToUtcIso(addDays(firstMonday, 7 * CHART_WEEKS), "00:00", timeZone);

  const supabase = await createClient();
  const [cohortsRes, enrolmentsRes, sessionsRes, modulesRes, attendanceRes] = await Promise.all([
    supabase
      .from("cohorts")
      .select("id, name, training_id, starts_on, ends_on, trainings!inner(name)")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .limit(1000),
    supabase
      .from("cohort_learners")
      .select("cohort_id, membership_id, created_at")
      .eq("organization_id", organizationId)
      .limit(20000),
    supabase
      .from("sessions")
      .select(SESSION_COLUMNS)
      .eq("organization_id", organizationId)
      .gte("starts_at", fromIso)
      .lt("starts_at", toIso)
      .order("starts_at")
      .limit(5000),
    supabase
      .from("training_modules")
      .select("training_id, planned_hours")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .limit(5000),
    withAttendance
      ? supabase
          .from("attendance_records")
          .select("session_id")
          .eq("organization_id", organizationId)
          .gte("recorded_at", fromIso)
          .limit(50000)
      : Promise.resolve(null),
  ]);
  if (cohortsRes.error || enrolmentsRes.error || sessionsRes.error || modulesRes.error) return null;
  if (attendanceRes?.error) return null;

  const cohorts: DashboardCohort[] = cohortsRes.data.map((c) => ({
    id: c.id,
    name: c.name,
    trainingId: c.training_id,
    trainingName: c.trainings.name,
    startsOn: c.starts_on,
    endsOn: c.ends_on,
  }));
  // Enrolments of archived groups are left out with their group.
  const activeIds = new Set(cohorts.map((c) => c.id));
  const enrolments: StatEnrolment[] = enrolmentsRes.data
    .filter((e) => activeIds.has(e.cohort_id))
    .map((e) => ({
      cohortId: e.cohort_id,
      membershipId: e.membership_id,
      createdAt: iso(e.created_at),
    }));

  const names = await trainerNames(organizationId, [
    ...new Set(sessionsRes.data.map((s) => s.trainer_membership_id).filter((id) => id !== null)),
  ]);
  const sessions: DashboardSession[] = sessionsRes.data
    .filter((s) => activeIds.has(s.cohort_id))
    .map((s) => ({
      id: s.id,
      cohortId: s.cohort_id,
      startsAt: iso(s.starts_at),
      endsAt: iso(s.ends_at),
      status: s.status,
      modality: s.modality,
      roomId: s.room_id,
      trainerId: s.trainer_membership_id,
      cohortName: s.cohorts.name,
      moduleName: s.training_modules?.name ?? null,
      roomName: s.rooms?.name ?? null,
      trainerName: s.trainer_membership_id ? (names.get(s.trainer_membership_id) ?? null) : null,
    }));

  // Progress needs all the cours of the running groups, older ones included.
  const runningIds = ongoingCohorts(cohorts, today).map((c) => c.id);
  let runningSessions: StatSession[] = [];
  if (runningIds.length > 0) {
    const { data, error } = await supabase
      .from("sessions")
      .select("id, cohort_id, trainer_membership_id, modality, room_id, starts_at, ends_at, status")
      .eq("organization_id", organizationId)
      .in("cohort_id", runningIds)
      .limit(10000);
    if (error) return null;
    runningSessions = data.map((s) => ({
      id: s.id,
      cohortId: s.cohort_id,
      startsAt: iso(s.starts_at),
      endsAt: iso(s.ends_at),
      status: s.status,
      modality: s.modality,
      roomId: s.room_id,
      trainerId: s.trainer_membership_id,
    }));
  }

  const trainingHours = new Map<string, number>();
  for (const m of modulesRes.data) {
    trainingHours.set(
      m.training_id,
      (trainingHours.get(m.training_id) ?? 0) + (m.planned_hours ?? 0),
    );
  }

  let presentBySession: Map<string, number> | null = null;
  if (attendanceRes) {
    presentBySession = new Map();
    for (const r of attendanceRes.data) {
      presentBySession.set(r.session_id, (presentBySession.get(r.session_id) ?? 0) + 1);
    }
  }

  return {
    today,
    nowIso,
    firstMonday,
    cohorts,
    enrolments,
    sessions,
    runningSessions,
    trainingHours,
    presentBySession,
  };
}
