import "server-only";

import { can, hasModule, type CentreContext } from "@/features/centres/queries";

// Who may open the attendance screens: the attendance team, or a trainer
// (the database then limits a trainer to their own cours). UX gate only:
// every database function checks again (private.can_run_attendance).
export function canRunAttendance(centre: CentreContext): boolean {
  if (!hasModule(centre, "attendance") || !hasModule(centre, "planning")) return false;
  return can(centre, "attendance", "update") || centre.roleKinds.has("trainer");
}
