"use server";

import {
  campusAddressSchema,
  campusSchema,
  campusTrainerSchema,
  type CampusInput,
} from "@kozo/shared";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, requireCentre, type CentreContext } from "@/features/centres/queries";
import { createClient } from "@/lib/supabase/server";

import { geocodeAddress } from "./geocode";

// Mutations on campuses. Each action: authorize (centre membership, MFA and
// permission), validate (zod), then write AS THE USER so RLS checks again.

type PostgresError = { code?: string; message?: string };

function fromDatabaseError(error: PostgresError): ActionState {
  const message = error.message ?? "";
  if (error.code === "23505" && message.includes("campuses_active_name_idx")) {
    return { error: null, fieldErrors: { name: "campuses.errors.nameTaken" } };
  }
  if (error.code === "23505" && message.includes("siret")) {
    return { error: null, fieldErrors: { siret: "campuses.errors.siretTaken" } };
  }
  if (error.code === "23514" && message.includes("campus_siret_mismatch")) {
    return { error: null, fieldErrors: { siret: "campuses.errors.siretSirenMismatch" } };
  }
  if (error.code === "42501") return { error: "common.forbidden" };
  // No user data in logs: only the database error code.
  console.error("campus write failed", { code: error.code });
  return { error: "common.genericError" };
}

// The position is computed from the address unless it was entered by hand.
async function toRow(input: CampusInput) {
  const position =
    input.latitude !== null && input.longitude !== null
      ? { latitude: input.latitude, longitude: input.longitude }
      : await geocodeAddress(input);

  return {
    name: input.name,
    address_line1: input.addressLine1,
    address_line2: input.addressLine2,
    postal_code: input.postalCode,
    city: input.city,
    siret: input.siret,
    attendance_radius_m: input.attendanceRadius,
    latitude: position?.latitude ?? null,
    longitude: position?.longitude ?? null,
  };
}

async function authorize(
  orgSlug: string,
  action: "create" | "update",
): Promise<CentreContext | null> {
  const centre = await requireCentre(orgSlug);
  return can(centre, "campuses", action) ? centre : null;
}

const campusIdSchema = z.uuid();

export async function createCampus(
  orgSlug: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create");
  if (!centre) return { error: "common.forbidden" };

  const parsed = campusSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("campuses")
    .insert({ organization_id: centre.organization.id, ...(await toRow(parsed.data)) });
  if (error) return fromDatabaseError(error);

  redirect(`/${orgSlug}/campuses`);
}

export async function updateCampus(
  orgSlug: string,
  campusId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update");
  if (!centre) return { error: "common.forbidden" };
  if (!campusIdSchema.safeParse(campusId).success) return { error: "campuses.errors.notFound" };

  const parsed = campusSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campuses")
    .update(await toRow(parsed.data))
    .eq("organization_id", centre.organization.id)
    .eq("id", campusId)
    .select("id");
  if (error) return fromDatabaseError(error);
  if (data.length === 0) return { error: "campuses.errors.notFound" };

  redirect(`/${orgSlug}/campuses`);
}

// Archived campuses stay attached to past sessions; they can be restored.
export async function setCampusArchived(
  orgSlug: string,
  campusId: string,
  archived: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update");
  if (!centre || !campusIdSchema.safeParse(campusId).success) {
    redirect(`/${orgSlug}/campuses?error=forbidden`);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("campuses")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("organization_id", centre.organization.id)
    .eq("id", campusId);

  if (error) {
    // Restoring can collide with an active campus of the same name.
    const reason = error.code === "23505" ? "nameTaken" : "generic";
    if (reason === "generic") console.error("campus archive failed", { code: error.code });
    redirect(`/${orgSlug}/campuses?error=${reason}`);
  }
  redirect(`/${orgSlug}/campuses`);
}

// "Compute from the address" button of the form.
export async function suggestCampusPosition(orgSlug: string, input: unknown): Promise<ActionState> {
  const centre = await requireCentre(orgSlug);
  if (!can(centre, "campuses", "create") && !can(centre, "campuses", "update")) {
    return { error: "common.forbidden" };
  }

  const parsed = campusAddressSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const position = await geocodeAddress(parsed.data);
  if (!position) return { error: "campuses.errors.positionNotFound" };
  return {
    error: null,
    data: { latitude: String(position.latitude), longitude: String(position.longitude) },
  };
}

// ---------------------------------------------------------------------------
// Trainers of a campus
// ---------------------------------------------------------------------------

const campusPath = (orgSlug: string, campusId: string) => `/${orgSlug}/campuses/${campusId}`;

export async function addCampusTrainer(
  orgSlug: string,
  campusId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update");
  if (!centre) return { error: "common.forbidden" };
  if (!campusIdSchema.safeParse(campusId).success) return { error: "campuses.errors.notFound" };
  const parsed = campusTrainerSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("campus_trainers").insert({
    organization_id: centre.organization.id,
    campus_id: campusId,
    membership_id: parsed.data.membershipId,
  });
  if (error) {
    if (error.code === "23505") redirect(`${campusPath(orgSlug, campusId)}?notice=trainerAdded`);
    if (error.code === "23514") {
      return { error: null, fieldErrors: { membershipId: "campuses.trainers.errors.notTrainer" } };
    }
    return fromDatabaseError(error);
  }
  redirect(`${campusPath(orgSlug, campusId)}?notice=trainerAdded`);
}

export async function removeCampusTrainer(
  orgSlug: string,
  campusId: string,
  linkId: string,
): Promise<void> {
  const centre = await authorize(orgSlug, "update");
  if (
    !centre ||
    !campusIdSchema.safeParse(campusId).success ||
    !z.uuid().safeParse(linkId).success
  ) {
    redirect(`/${orgSlug}/campuses?error=forbidden`);
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("campus_trainers")
    .delete()
    .eq("organization_id", centre.organization.id)
    .eq("campus_id", campusId)
    .eq("id", linkId);
  if (error) {
    console.error("campus trainer removal failed", { code: error.code });
    redirect(`${campusPath(orgSlug, campusId)}?error=generic`);
  }
  redirect(`${campusPath(orgSlug, campusId)}?notice=trainerRemoved`);
}
