"use server";

import {
  cohortDetailsSchema,
  cohortSchema,
  enrolLearnerSchema,
  trainingModuleSchema,
  trainingSchema,
  type CohortDetailsInput,
} from "@kozo/shared";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, requireCentre, type CentreContext } from "@/features/centres/queries";
import { createClient } from "@/lib/supabase/server";

// Mutations on the planning catalogue (formations, modules, groupes,
// inscriptions). Each action: authorize (centre membership, MFA, planning
// module and permission), validate (zod), then write AS THE USER so RLS
// checks again.

type PostgresError = { code?: string; message?: string };
type Entity = "training" | "module" | "cohort" | "enrolment";

const NAME_TAKEN: Record<Entity, string> = {
  training: "planning.errors.trainingNameTaken",
  module: "planning.errors.moduleNameTaken",
  cohort: "planning.errors.cohortNameTaken",
  enrolment: "planning.errors.alreadyEnrolled",
};

function fromDatabaseError(entity: Entity, error: PostgresError): ActionState {
  const message = error.message ?? "";
  if (error.code === "23505") {
    return entity === "enrolment"
      ? { error: NAME_TAKEN.enrolment }
      : { error: null, fieldErrors: { name: NAME_TAKEN[entity] } };
  }
  if (error.code === "23514" && message.includes("cohort_learner_not_learner")) {
    return { error: "planning.errors.notALearner" };
  }
  // 23503: a referenced row (training, campus, learner) is not in this centre.
  if (error.code === "23503") return { error: "planning.errors.notFound" };
  if (error.code === "42501") return { error: "common.forbidden" };
  // No user data in logs: only the database error code.
  console.error("planning write failed", { entity, code: error.code });
  return { error: "common.genericError" };
}

const idSchema = z.uuid();

async function authorize(
  orgSlug: string,
  action: "create" | "update" | "delete",
  ids: string[],
): Promise<CentreContext | null> {
  const centre = await requireCentre(orgSlug);
  if (!can(centre, "planning", action)) return null;
  if (!ids.every((id) => idSchema.safeParse(id).success)) return null;
  return centre;
}

const trainingsPath = (orgSlug: string) => `/${orgSlug}/trainings`;
const trainingPath = (orgSlug: string, trainingId: string) =>
  `${trainingsPath(orgSlug)}/${trainingId}`;
const cohortsPath = (orgSlug: string) => `/${orgSlug}/cohorts`;
const cohortPath = (orgSlug: string, cohortId: string) => `${cohortsPath(orgSlug)}/${cohortId}`;

// ---------------------------------------------------------------------------
// Formations
// ---------------------------------------------------------------------------

export async function createTraining(
  orgSlug: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create", []);
  if (!centre) return { error: "common.forbidden" };

  const parsed = trainingSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trainings")
    .insert({ organization_id: centre.organization.id, ...parsed.data })
    .select("id")
    .single();
  if (error) return fromDatabaseError("training", error);

  // Next step: add its modules.
  redirect(trainingPath(orgSlug, data.id));
}

export async function updateTraining(
  orgSlug: string,
  trainingId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update", [trainingId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = trainingSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trainings")
    .update(parsed.data)
    .eq("organization_id", centre.organization.id)
    .eq("id", trainingId)
    .select("id");
  if (error) return fromDatabaseError("training", error);
  if (data.length === 0) return { error: "planning.errors.notFound" };

  redirect(`${trainingPath(orgSlug, trainingId)}?notice=saved`);
}

// Archived trainings stay attached to their cohorts and past cours.
export async function setTrainingArchived(
  orgSlug: string,
  trainingId: string,
  archived: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update", [trainingId]);
  if (!centre) redirect(`${trainingsPath(orgSlug)}?error=forbidden`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("trainings")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("organization_id", centre.organization.id)
    .eq("id", trainingId);
  if (error) redirect(`${trainingsPath(orgSlug)}?error=${archiveErrorReason("training", error)}`);
  redirect(trainingsPath(orgSlug));
}

function archiveErrorReason(entity: Entity, error: PostgresError): "nameTaken" | "generic" {
  // Restoring can collide with an active row of the same name.
  if (error.code === "23505") return "nameTaken";
  console.error("planning archive failed", { entity, code: error.code });
  return "generic";
}

// ---------------------------------------------------------------------------
// Modules of a formation
// ---------------------------------------------------------------------------

export async function createModule(
  orgSlug: string,
  trainingId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create", [trainingId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = trainingModuleSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  // New modules go last.
  const { count } = await supabase
    .from("training_modules")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", centre.organization.id)
    .eq("training_id", trainingId);

  const { error } = await supabase.from("training_modules").insert({
    organization_id: centre.organization.id,
    training_id: trainingId,
    name: parsed.data.name,
    planned_hours: parsed.data.plannedHours,
    position: count ?? 0,
  });
  if (error) return fromDatabaseError("module", error);

  redirect(`${trainingPath(orgSlug, trainingId)}?notice=moduleAdded`);
}

export async function updateModule(
  orgSlug: string,
  trainingId: string,
  moduleId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update", [trainingId, moduleId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = trainingModuleSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_modules")
    .update({ name: parsed.data.name, planned_hours: parsed.data.plannedHours })
    .eq("organization_id", centre.organization.id)
    .eq("training_id", trainingId)
    .eq("id", moduleId)
    .select("id");
  if (error) return fromDatabaseError("module", error);
  if (data.length === 0) return { error: "planning.errors.notFound" };

  redirect(trainingPath(orgSlug, trainingId));
}

export async function setModuleArchived(
  orgSlug: string,
  trainingId: string,
  moduleId: string,
  archived: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update", [trainingId, moduleId]);
  if (!centre) redirect(`${trainingsPath(orgSlug)}?error=forbidden`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("training_modules")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("organization_id", centre.organization.id)
    .eq("training_id", trainingId)
    .eq("id", moduleId);
  if (error) {
    redirect(`${trainingPath(orgSlug, trainingId)}?error=${archiveErrorReason("module", error)}`);
  }
  redirect(trainingPath(orgSlug, trainingId));
}

// ---------------------------------------------------------------------------
// Groupes
// ---------------------------------------------------------------------------

function cohortRow(input: CohortDetailsInput) {
  return {
    name: input.name,
    starts_on: input.startsOn,
    ends_on: input.endsOn,
    default_campus_id: input.defaultCampusId,
  };
}

export async function createCohort(
  orgSlug: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create", []);
  if (!centre) return { error: "common.forbidden" };

  const parsed = cohortSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cohorts")
    .insert({
      organization_id: centre.organization.id,
      training_id: parsed.data.trainingId,
      ...cohortRow(parsed.data),
    })
    .select("id")
    .single();
  if (error) return fromDatabaseError("cohort", error);

  // Next step: enrol its learners.
  redirect(cohortPath(orgSlug, data.id));
}

export async function updateCohort(
  orgSlug: string,
  cohortId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update", [cohortId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = cohortDetailsSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cohorts")
    .update(cohortRow(parsed.data))
    .eq("organization_id", centre.organization.id)
    .eq("id", cohortId)
    .select("id");
  if (error) return fromDatabaseError("cohort", error);
  if (data.length === 0) return { error: "planning.errors.notFound" };

  redirect(`${cohortPath(orgSlug, cohortId)}?notice=saved`);
}

export async function setCohortArchived(
  orgSlug: string,
  cohortId: string,
  archived: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update", [cohortId]);
  if (!centre) redirect(`${cohortsPath(orgSlug)}?error=forbidden`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("cohorts")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("organization_id", centre.organization.id)
    .eq("id", cohortId);
  if (error) redirect(`${cohortsPath(orgSlug)}?error=${archiveErrorReason("cohort", error)}`);
  redirect(cohortsPath(orgSlug));
}

// ---------------------------------------------------------------------------
// Inscriptions
// ---------------------------------------------------------------------------

export async function enrolLearner(
  orgSlug: string,
  cohortId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create", [cohortId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = enrolLearnerSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("cohort_learners").insert({
    organization_id: centre.organization.id,
    cohort_id: cohortId,
    membership_id: parsed.data.membershipId,
  });
  if (error) return fromDatabaseError("enrolment", error);

  redirect(`${cohortPath(orgSlug, cohortId)}?notice=enrolled`);
}

export async function unenrolLearner(
  orgSlug: string,
  cohortId: string,
  enrolmentId: string,
): Promise<void> {
  const centre = await authorize(orgSlug, "delete", [cohortId, enrolmentId]);
  if (!centre) redirect(`${cohortPath(orgSlug, cohortId)}?error=forbidden`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("cohort_learners")
    .delete()
    .eq("organization_id", centre.organization.id)
    .eq("cohort_id", cohortId)
    .eq("id", enrolmentId);
  if (error) {
    console.error("unenrol failed", { code: error.code });
    redirect(`${cohortPath(orgSlug, cohortId)}?error=generic`);
  }
  redirect(cohortPath(orgSlug, cohortId));
}
