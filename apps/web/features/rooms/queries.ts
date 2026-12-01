import "server-only";

import type { RoomFormValues, Tables } from "@kozo/shared";

import { createClient } from "@/lib/supabase/server";

export type Room = Tables<"rooms">;

const ROOM_COLUMNS =
  "id, organization_id, campus_id, name, capacity, is_accessible, archived_at, created_at, updated_at";

// Read AS THE USER: RLS only returns rooms of centres they belong to.
// A campus has a few dozen rooms at most: no pagination needed.
export async function listRooms(organizationId: string, campusId: string): Promise<Room[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rooms")
    .select(ROOM_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("campus_id", campusId)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("name")
    .limit(500);
  if (error) return null;
  return data;
}

export async function getRoom(
  organizationId: string,
  campusId: string,
  roomId: string,
): Promise<Room | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("rooms")
    .select(ROOM_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("campus_id", campusId)
    .eq("id", roomId)
    .maybeSingle();
  return data;
}

export function toRoomFormValues(room: Room): RoomFormValues {
  return {
    name: room.name,
    capacity: room.capacity === null ? "" : String(room.capacity),
    isAccessible: room.is_accessible,
  };
}
