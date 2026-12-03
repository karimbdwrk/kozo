import "server-only";

import { createClient } from "@/lib/supabase/server";

import { learnerLabel } from "@/features/planning/queries";

export type CampusTrainer = { linkId: string; membershipId: string; label: string };
export type TrainerOption = { membershipId: string; label: string };

// Trainers of the centre (role kind "trainer"), and those attached to a campus.
export async function getCampusTrainers(
  organizationId: string,
  campusId: string,
): Promise<{ attached: CampusTrainer[]; available: TrainerOption[] } | null> {
  const supabase = await createClient();
  const [trainers, links] = await Promise.all([
    supabase
      .from("team_members")
      .select("id, first_name, last_name, email")
      .eq("organization_id", organizationId)
      .eq("role_kind", "trainer")
      .eq("status", "active")
      .limit(2000),
    supabase
      .from("campus_trainers")
      .select("id, membership_id")
      .eq("organization_id", organizationId)
      .eq("campus_id", campusId)
      .limit(2000),
  ]);
  if (trainers.error || links.error) return null;

  const all = trainers.data
    .filter((m): m is typeof m & { id: string } => m.id !== null)
    .map((m) => ({
      membershipId: m.id,
      label: learnerLabel({ firstName: m.first_name, lastName: m.last_name, email: m.email }),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
  const linkByMember = new Map(links.data.map((l) => [l.membership_id, l.id]));

  return {
    attached: all
      .filter((tr) => linkByMember.has(tr.membershipId))
      .map((tr) => ({ ...tr, linkId: linkByMember.get(tr.membershipId) as string })),
    available: all.filter((tr) => !linkByMember.has(tr.membershipId)),
  };
}

// Campuses where a trainer teaches (team page, trainer dashboard).
export async function listTrainerCampuses(
  organizationId: string,
  membershipIds: string[],
): Promise<{ id: string; name: string }[]> {
  if (membershipIds.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("campus_trainers")
    .select("campus_id, campuses!inner(name, archived_at)")
    .eq("organization_id", organizationId)
    .in("membership_id", membershipIds)
    .limit(200);
  const campuses = new Map<string, string>();
  for (const row of data ?? []) {
    if (row.campuses.archived_at === null) campuses.set(row.campus_id, row.campuses.name);
  }
  return [...campuses.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
