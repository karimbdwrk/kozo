import "server-only";

import { can, hasModule, type CentreContext } from "@/features/centres/queries";

// Who sees the planning, and how:
//   "team"    — planning:read, the whole centre's cours;
//   "trainer" — a trainer, only the cours they teach (RLS also limits them).
export type PlanningAccess = "team" | "trainer";

export function planningAccess(centre: CentreContext): PlanningAccess | null {
  if (can(centre, "planning", "read")) return "team";
  if (hasModule(centre, "planning") && centre.roleKinds.has("trainer")) return "trainer";
  return null;
}
