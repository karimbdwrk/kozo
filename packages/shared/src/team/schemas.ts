import { z } from "zod";

import { emailSchema, personNameSchema } from "../auth/schemas";

// Error messages are message keys, translated by each app.
export const TEAM_ERROR = {
  roleRequired: "team.errors.roleRequired",
  companyRequired: "team.errors.companyRequired",
  funderRequired: "team.errors.funderRequired",
} as const;

// "" (empty select) -> null; otherwise a uuid.
const optionalId = z
  .string()
  .refine((v) => v === "" || z.uuid().safeParse(v).success)
  .transform((v) => (v === "" ? null : v));

// Shared by "invite" and "change role": the company / funder is required by
// the role kind, which only the server knows for sure (it re-checks it, and so
// does the database).
export const memberRoleSchema = z.object({
  roleId: z.uuid(TEAM_ERROR.roleRequired),
  companyId: optionalId,
  funderId: optionalId,
});

export const inviteMemberSchema = memberRoleSchema.extend({
  email: emailSchema,
  firstName: personNameSchema,
  lastName: personNameSchema,
});

// A member's name, corrected by the centre.
export const memberNameSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
});

export type MemberNameInput = z.output<typeof memberNameSchema>;

export type MemberRoleFormValues = z.input<typeof memberRoleSchema>;
export type MemberRoleInput = z.output<typeof memberRoleSchema>;
export type InviteMemberFormValues = z.input<typeof inviteMemberSchema>;
export type InviteMemberInput = z.output<typeof inviteMemberSchema>;

export const emptyInviteMemberForm: InviteMemberFormValues = {
  email: "",
  firstName: "",
  lastName: "",
  roleId: "",
  companyId: "",
  funderId: "",
};

// ---------------------------------------------------------------------------
// Team list query (URL search params). Invalid values fall back to defaults:
// a hand-edited URL never breaks the page.
// ---------------------------------------------------------------------------
export const TEAM_PAGE_SIZE = 25;
export const TEAM_SORT_FIELDS = [
  "last_name",
  "email",
  "role_name",
  "status",
  "created_at",
] as const;
export const MEMBERSHIP_STATUSES = ["invited", "active", "suspended"] as const;

const single = (v: unknown) => (Array.isArray(v) ? v[0] : v);

export const teamQuerySchema = z.object({
  page: z.preprocess(single, z.coerce.number().int().min(1).max(10_000).catch(1)),
  sort: z.preprocess(single, z.enum(TEAM_SORT_FIELDS).catch("last_name")),
  dir: z.preprocess(single, z.enum(["asc", "desc"]).catch("asc")),
  status: z.preprocess(single, z.enum(MEMBERSHIP_STATUSES).optional().catch(undefined)),
  q: z.preprocess(single, z.string().trim().max(100).optional().catch(undefined)),
});

export type TeamQuery = z.output<typeof teamQuerySchema>;

// Keeps a search term safe inside a PostgREST "or" filter and literal inside
// ILIKE: removes the filter syntax characters and the LIKE wildcards.
export function sanitizeSearch(value: string): string {
  return value
    .replace(/[,()"'\\%_*:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Invitation link (/invitation?token_hash=…&type=…). "recovery" is used for an
// account that already exists: it lets the person choose a password too.
export const INVITATION_LINK_TYPES = ["invite", "recovery"] as const;

export const invitationLinkSchema = z.object({
  tokenHash: z.string().regex(/^[A-Za-z0-9_-]{16,200}$/),
  type: z.enum(INVITATION_LINK_TYPES),
});

export type InvitationLink = z.output<typeof invitationLinkSchema>;
