import "server-only";

import type {
  CohortDetailsFormValues,
  Tables,
  TrainingFormValues,
  TrainingModuleFormValues,
} from "@kozo/shared";

import { createClient } from "@/lib/supabase/server";

export type Training = Tables<"trainings">;
export type TrainingModule = Tables<"training_modules">;
export type Cohort = Tables<"cohorts">;

export type CohortWithTraining = Cohort & { training_name: string };

export type EnrolledLearner = {
  enrolmentId: string;
  membershipId: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
};

export type LearnerOption = { membershipId: string; label: string };

const TRAINING_COLUMNS =
  "id, organization_id, name, code, description, archived_at, created_at, updated_at";
const MODULE_COLUMNS =
  "id, organization_id, training_id, name, planned_hours, position, archived_at, created_at, updated_at";
const COHORT_COLUMNS =
  "id, organization_id, training_id, name, starts_on, ends_on, default_campus_id, archived_at, created_at, updated_at";

// Reads run AS THE USER: RLS only returns rows of centres they belong to,
// and nothing at all when the planning module is off.
// A centre has at most a few hundred trainings and cohorts: no pagination yet.

export async function listTrainings(organizationId: string): Promise<Training[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trainings")
    .select(TRAINING_COLUMNS)
    .eq("organization_id", organizationId)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("name")
    .limit(1000);
  if (error) return null;
  return data;
}

export type TrainingSummary = Training & {
  moduleCount: number;
  // Sum of the planned hours of the modules that have some.
  plannedHours: number;
  cohortCount: number;
};

// The catalogue page: each training with what it holds (active modules and
// groups only), so a row tells what is inside without opening it.
export async function listTrainingSummaries(
  organizationId: string,
): Promise<TrainingSummary[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trainings")
    .select(
      `${TRAINING_COLUMNS}, training_modules(planned_hours, archived_at), cohorts(archived_at)`,
    )
    .eq("organization_id", organizationId)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("name")
    .limit(1000);
  if (error) return null;
  return data.map(({ training_modules, cohorts, ...training }) => {
    const modules = training_modules.filter((m) => m.archived_at === null);
    return {
      ...training,
      moduleCount: modules.length,
      plannedHours: modules.reduce((sum, m) => sum + (m.planned_hours ?? 0), 0),
      cohortCount: cohorts.filter((c) => c.archived_at === null).length,
    };
  });
}

export async function getTraining(
  organizationId: string,
  trainingId: string,
): Promise<Training | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("trainings")
    .select(TRAINING_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", trainingId)
    .maybeSingle();
  return data;
}

export async function listModules(
  organizationId: string,
  trainingId: string,
): Promise<TrainingModule[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_modules")
    .select(MODULE_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("training_id", trainingId)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("position")
    .order("name")
    .limit(500);
  if (error) return null;
  return data;
}

export async function getModule(
  organizationId: string,
  trainingId: string,
  moduleId: string,
): Promise<TrainingModule | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_modules")
    .select(MODULE_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("training_id", trainingId)
    .eq("id", moduleId)
    .maybeSingle();
  return data;
}

export async function listCohorts(
  organizationId: string,
  filter: { trainingId?: string } = {},
): Promise<CohortWithTraining[] | null> {
  const supabase = await createClient();
  let query = supabase
    .from("cohorts")
    .select(`${COHORT_COLUMNS}, trainings!inner(name)`)
    .eq("organization_id", organizationId);
  if (filter.trainingId) query = query.eq("training_id", filter.trainingId);
  const { data, error } = await query
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("starts_on", { ascending: false, nullsFirst: false })
    .order("name")
    .limit(1000);
  if (error) return null;
  return data.map(({ trainings, ...cohort }) => ({ ...cohort, training_name: trainings.name }));
}

export type CohortSummary = CohortWithTraining & { learnerCount: number };

// The groups page: each group with its training and how many learners it has.
export async function listCohortSummaries(organizationId: string): Promise<CohortSummary[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cohorts")
    .select(`${COHORT_COLUMNS}, trainings!inner(name), cohort_learners(count)`)
    .eq("organization_id", organizationId)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("starts_on", { ascending: false, nullsFirst: false })
    .order("name")
    .limit(1000);
  if (error) return null;
  return data.map(({ trainings, cohort_learners, ...cohort }) => ({
    ...cohort,
    training_name: trainings.name,
    learnerCount: cohort_learners[0]?.count ?? 0,
  }));
}

export async function getCohort(
  organizationId: string,
  cohortId: string,
): Promise<CohortWithTraining | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cohorts")
    .select(`${COHORT_COLUMNS}, trainings!inner(name)`)
    .eq("organization_id", organizationId)
    .eq("id", cohortId)
    .maybeSingle();
  if (!data) return null;
  const { trainings, ...cohort } = data;
  return { ...cohort, training_name: trainings.name };
}

// Names come from the team_members view (needs team:read). Without it the
// enrolment is still listed, without a name.
export async function listEnrolledLearners(
  organizationId: string,
  cohortId: string,
): Promise<EnrolledLearner[] | null> {
  const supabase = await createClient();
  const { data: enrolments, error } = await supabase
    .from("cohort_learners")
    .select("id, membership_id")
    .eq("organization_id", organizationId)
    .eq("cohort_id", cohortId)
    .limit(1000);
  if (error) return null;
  if (enrolments.length === 0) return [];

  const { data: members } = await supabase
    .from("team_members")
    .select("id, first_name, last_name, email")
    .eq("organization_id", organizationId)
    .in(
      "id",
      enrolments.map((e) => e.membership_id),
    );
  const byId = new Map((members ?? []).map((m) => [m.id, m]));

  return enrolments
    .map((e) => {
      const member = byId.get(e.membership_id);
      return {
        enrolmentId: e.id,
        membershipId: e.membership_id,
        firstName: member?.first_name ?? null,
        lastName: member?.last_name ?? null,
        email: member?.email ?? null,
      };
    })
    .sort((a, b) => learnerLabel(a).localeCompare(learnerLabel(b), "fr"));
}

export function learnerLabel(p: {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
}): string {
  const name = [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
  if (name && p.email) return `${name} (${p.email})`;
  return name || p.email || "—";
}

// Active and invited learners of the centre not yet in this cohort.
export async function listEnrolableLearners(
  organizationId: string,
  enrolledMembershipIds: ReadonlySet<string>,
): Promise<LearnerOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_members")
    .select("id, first_name, last_name, email")
    .eq("organization_id", organizationId)
    .eq("role_kind", "learner")
    .in("status", ["active", "invited"])
    .limit(2000);
  return (data ?? [])
    .filter(
      (m): m is typeof m & { id: string } => m.id !== null && !enrolledMembershipIds.has(m.id),
    )
    .map((m) => ({
      membershipId: m.id,
      label: learnerLabel({ firstName: m.first_name, lastName: m.last_name, email: m.email }),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

export function toTrainingFormValues(training: Training): TrainingFormValues {
  return {
    name: training.name,
    code: training.code ?? "",
    description: training.description ?? "",
  };
}

export function toModuleFormValues(module: TrainingModule): TrainingModuleFormValues {
  return {
    name: module.name,
    plannedHours:
      module.planned_hours === null ? "" : String(module.planned_hours).replace(".", ","),
  };
}

export function toCohortDetailsFormValues(cohort: Cohort): CohortDetailsFormValues {
  return {
    name: cohort.name,
    startsOn: cohort.starts_on ?? "",
    endsOn: cohort.ends_on ?? "",
    defaultCampusId: cohort.default_campus_id ?? "",
  };
}
