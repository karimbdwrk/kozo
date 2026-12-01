"use server";

import { roomSchema, type RoomInput } from "@kozo/shared";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, requireCentre, type CentreContext } from "@/features/centres/queries";
import { createClient } from "@/lib/supabase/server";

// Mutations on rooms. Each action: authorize (centre membership, MFA and
// permission), validate (zod), then write AS THE USER so RLS checks again.

type PostgresError = { code?: string; message?: string };

function fromDatabaseError(error: PostgresError): ActionState {
  const message = error.message ?? "";
  if (error.code === "23505") {
    return { error: null, fieldErrors: { name: "rooms.errors.nameTaken" } };
  }
  if (error.code === "23514" && message.includes("room_campus_archived")) {
    return { error: "rooms.errors.campusArchived" };
  }
  // 23503: the campus does not exist in this centre.
  if (error.code === "23503") return { error: "campuses.errors.notFound" };
  if (error.code === "42501") return { error: "common.forbidden" };
  // No user data in logs: only the database error code.
  console.error("room write failed", { code: error.code });
  return { error: "common.genericError" };
}

function toRow(input: RoomInput) {
  return { name: input.name, capacity: input.capacity, is_accessible: input.isAccessible };
}

const idSchema = z.uuid();

async function authorize(
  orgSlug: string,
  action: "create" | "update",
  ids: string[],
): Promise<CentreContext | null> {
  const centre = await requireCentre(orgSlug);
  if (!can(centre, "rooms", action)) return null;
  if (!ids.every((id) => idSchema.safeParse(id).success)) return null;
  return centre;
}

const roomsPath = (orgSlug: string, campusId: string) => `/${orgSlug}/campuses/${campusId}/rooms`;

export async function createRoom(
  orgSlug: string,
  campusId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create", [campusId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("rooms").insert({
    organization_id: centre.organization.id,
    campus_id: campusId,
    ...toRow(parsed.data),
  });
  if (error) return fromDatabaseError(error);

  redirect(roomsPath(orgSlug, campusId));
}

export async function updateRoom(
  orgSlug: string,
  campusId: string,
  roomId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update", [campusId, roomId]);
  if (!centre) return { error: "common.forbidden" };

  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rooms")
    .update(toRow(parsed.data))
    .eq("organization_id", centre.organization.id)
    .eq("campus_id", campusId)
    .eq("id", roomId)
    .select("id");
  if (error) return fromDatabaseError(error);
  if (data.length === 0) return { error: "rooms.errors.notFound" };

  redirect(roomsPath(orgSlug, campusId));
}

// Archived rooms stay attached to past sessions; they can be restored.
export async function setRoomArchived(
  orgSlug: string,
  campusId: string,
  roomId: string,
  archived: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update", [campusId, roomId]);
  if (!centre) redirect(`/${orgSlug}/campuses?error=forbidden`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("rooms")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("organization_id", centre.organization.id)
    .eq("campus_id", campusId)
    .eq("id", roomId);

  if (error) {
    // Restoring can collide with an active room of the same name.
    const reason = error.code === "23505" ? "nameTaken" : "generic";
    if (reason === "generic") console.error("room archive failed", { code: error.code });
    redirect(`${roomsPath(orgSlug, campusId)}?error=${reason}`);
  }
  redirect(roomsPath(orgSlug, campusId));
}
