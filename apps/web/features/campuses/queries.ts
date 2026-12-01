import "server-only";

import type { CampusFormValues, Tables } from "@kozo/shared";

import { createClient } from "@/lib/supabase/server";

export type Campus = Tables<"campuses">;

const CAMPUS_COLUMNS =
  "id, organization_id, name, address_line1, address_line2, postal_code, city, siret, latitude, longitude, attendance_radius_m, archived_at, created_at, updated_at";

// Read AS THE USER: RLS only returns campuses of centres they belong to.
// A centre has a handful of campuses: no pagination needed.
export async function listCampuses(organizationId: string): Promise<Campus[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campuses")
    .select(CAMPUS_COLUMNS)
    .eq("organization_id", organizationId)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("name")
    .limit(200);
  if (error) return null;
  return data;
}

export async function getCampus(organizationId: string, campusId: string): Promise<Campus | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("campuses")
    .select(CAMPUS_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", campusId)
    .maybeSingle();
  return data;
}

export function toCampusFormValues(campus: Campus): CampusFormValues {
  return {
    name: campus.name,
    addressLine1: campus.address_line1,
    addressLine2: campus.address_line2 ?? "",
    postalCode: campus.postal_code,
    city: campus.city,
    siret: campus.siret ?? "",
    attendanceRadius: String(campus.attendance_radius_m),
    latitude: campus.latitude === null ? "" : String(campus.latitude),
    longitude: campus.longitude === null ? "" : String(campus.longitude),
  };
}
