"use server";

import {
  inviteMemberSchema,
  memberNameSchema,
  memberRoleSchema,
  type MemberRoleInput,
} from "@kozo/shared";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, requireCentre, type CentreContext } from "@/features/centres/queries";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";
import { siteOrigin } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { invitationEmail } from "./emails";
import { listAssignableRoles } from "./queries";

// Team actions. Each one: authorize (membership, MFA, permission), validate
// (zod), then write AS THE USER so RLS checks again. The secret key is only
// used for what RLS cannot do: creating the invited account and its one-time
// link (Supabase Auth admin API).
// Logs never contain e-mails or names: only error codes.

type PostgresError = { code?: string; message?: string };

const idSchema = z.uuid();
const teamPath = (orgSlug: string) => `/${orgSlug}/team`;
const memberPath = (orgSlug: string, id: string) => `/${orgSlug}/team/${id}`;

async function authorize(
  orgSlug: string,
  action: "create" | "update" | "delete",
): Promise<CentreContext | null> {
  const centre = await requireCentre(orgSlug);
  return can(centre, "team", action) ? centre : null;
}

// The company / funder must match the role kind (the database checks it too).
async function checkRole(
  centre: CentreContext,
  input: MemberRoleInput,
): Promise<ActionState | null> {
  const role = (await listAssignableRoles(centre.organization.id)).find(
    (r) => r.id === input.roleId,
  );
  if (!role) return { error: null, fieldErrors: { roleId: "team.errors.roleNotAllowed" } };
  if (role.kind === "company" && !input.companyId) {
    return { error: null, fieldErrors: { companyId: "team.errors.companyRequired" } };
  }
  if (role.kind === "funder" && !input.funderId) {
    return { error: null, fieldErrors: { funderId: "team.errors.funderRequired" } };
  }
  return null;
}

function scopeFor(input: MemberRoleInput, kind: string) {
  return {
    company_id: kind === "company" ? input.companyId : null,
    funder_id: kind === "funder" ? input.funderId : null,
  };
}

function fromMembershipError(error: PostgresError): ActionState {
  if (error.code === "23505") return { error: "team.errors.alreadyMember" };
  if (error.code === "23514") return { error: "team.errors.scopeInvalid" };
  if (error.code === "42501") return { error: "common.forbidden" };
  if (error.code === "P0001") return { error: "team.errors.lastOwner" };
  console.error("membership write failed", { code: error.code });
  return { error: "common.genericError" };
}

// One way for every invitation: Supabase only generates the one-time link
// (no e-mail from Supabase), Kozo sends the e-mail itself through Resend.
// New or never-activated account: "invite" link. Confirmed account: "recovery"
// link (it also lets someone who never set a password choose one).
async function prepareInvitationLink(
  admin: ReturnType<typeof createAdminClient>,
  email: string,
): Promise<{ userId: string; acceptPath: string } | { error: string }> {
  let type: "invite" | "recovery" = "invite";
  let link = await admin.auth.admin.generateLink({ type: "invite", email });
  if (link.error?.code === "email_exists") {
    type = "recovery";
    link = await admin.auth.admin.generateLink({ type: "recovery", email });
  }
  if (link.error) {
    if (link.error.code === "over_email_send_rate_limit" || link.error.status === 429) {
      return { error: "auth.errors.tooManyRequests" };
    }
    console.error("invitation link failed", { code: link.error.code });
    return { error: "common.genericError" };
  }
  const tokenHash = encodeURIComponent(link.data.properties.hashed_token);
  return {
    userId: link.data.user.id,
    acceptPath: `/invitation?token_hash=${tokenHash}&type=${type}`,
  };
}

async function sendInvitation(params: {
  email: string;
  centreName: string;
  origin: string;
  acceptPath: string;
}): Promise<boolean> {
  return sendEmail(
    invitationEmail({
      to: params.email,
      centreName: params.centreName,
      acceptUrl: `${params.origin}${params.acceptPath}`,
      loginUrl: `${params.origin}/login`,
    }),
  );
}

// ---------------------------------------------------------------------------
// Invite
// ---------------------------------------------------------------------------
export async function inviteMember(
  orgSlug: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "create");
  if (!centre) return { error: "common.forbidden" };

  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { email } = parsed.data;

  const roleError = await checkRole(centre, parsed.data);
  if (roleError) return roleError;
  const role = (await listAssignableRoles(centre.organization.id)).find(
    (r) => r.id === parsed.data.roleId,
  );
  if (!role) return { error: "common.forbidden" };

  // Nothing is created if the invitation cannot be e-mailed.
  if (!isEmailConfigured()) return { error: "team.errors.emailNotConfigured" };

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    console.error("invite unavailable: SUPABASE_SECRET_KEY is not configured");
    return { error: "common.genericError" };
  }

  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  const link = await prepareInvitationLink(admin, email);
  if ("error" in link) return { error: link.error };
  // Name given by the inviter, only if the profile has none yet: an existing
  // account keeps the name its owner chose. The invitee can fix it on activation.
  await admin
    .from("profiles")
    .update({ first_name: parsed.data.firstName, last_name: parsed.data.lastName })
    .eq("id", link.userId)
    .eq("first_name", "")
    .eq("last_name", "");

  // Delete an account created for this invitation if anything fails next.
  const undoAccount = async () => {
    if (!existing) await admin.auth.admin.deleteUser(link.userId);
  };

  const supabase = await createClient();
  const { data: membership, error } = await supabase
    .from("memberships")
    .insert({
      organization_id: centre.organization.id,
      user_id: link.userId,
      role_id: role.id,
      status: "invited",
      ...scopeFor(parsed.data, role.kind),
    })
    .select("id")
    .single();

  if (error) {
    await undoAccount();
    return fromMembershipError(error);
  }

  const sent = await sendInvitation({
    email,
    centreName: centre.organization.name,
    origin: await siteOrigin(),
    acceptPath: link.acceptPath,
  });
  if (!sent) {
    await admin.from("memberships").delete().eq("id", membership.id);
    await undoAccount();
    return { error: "team.errors.emailFailed" };
  }

  // Same outcome whether the address already had an account or not.
  redirect(`${teamPath(orgSlug)}?notice=invited`);
}

// ---------------------------------------------------------------------------
// Resend an invitation (pending memberships only). A new link replaces the
// previous one.
// ---------------------------------------------------------------------------
export async function resendInvitation(orgSlug: string, membershipId: string): Promise<void> {
  const centre = await authorize(orgSlug, "create");
  if (!centre || !idSchema.safeParse(membershipId).success) {
    redirect(`${teamPath(orgSlug)}?error=forbidden`);
  }
  if (!isEmailConfigured()) {
    redirect(`${memberPath(orgSlug, membershipId)}?error=emailNotConfigured`);
  }

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("team_members")
    .select("email, status")
    .eq("organization_id", centre.organization.id)
    .eq("id", membershipId)
    .maybeSingle();
  if (!member?.email || member.status !== "invited") {
    redirect(`${memberPath(orgSlug, membershipId)}?error=notInvited`);
  }

  const link = await prepareInvitationLink(createAdminClient(), member.email);
  if ("error" in link) {
    const reason = link.error === "auth.errors.tooManyRequests" ? "rateLimited" : "generic";
    redirect(`${memberPath(orgSlug, membershipId)}?error=${reason}`);
  }

  const sent = await sendInvitation({
    email: member.email,
    centreName: centre.organization.name,
    origin: await siteOrigin(),
    acceptPath: link.acceptPath,
  });
  if (!sent) redirect(`${memberPath(orgSlug, membershipId)}?error=emailFailed`);

  redirect(`${memberPath(orgSlug, membershipId)}?notice=resent`);
}

// ---------------------------------------------------------------------------
// Suspend / reactivate (an invitation is only activated by its recipient)
// ---------------------------------------------------------------------------
export async function setMemberSuspended(
  orgSlug: string,
  membershipId: string,
  suspended: boolean,
): Promise<void> {
  const centre = await authorize(orgSlug, "update");
  if (!centre || !idSchema.safeParse(membershipId).success) {
    redirect(`${teamPath(orgSlug)}?error=forbidden`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .update({ status: suspended ? "suspended" : "active" })
    .eq("organization_id", centre.organization.id)
    .eq("id", membershipId)
    .eq("status", suspended ? "active" : "suspended")
    .select("id");

  if (error || data.length === 0) {
    const reason = error ? (fromMembershipError(error).error ?? "generic") : "forbidden";
    redirect(`${memberPath(orgSlug, membershipId)}?error=${encodeURIComponent(reason)}`);
  }
  redirect(memberPath(orgSlug, membershipId));
}

// ---------------------------------------------------------------------------
// Remove from the centre (the account itself is kept)
// ---------------------------------------------------------------------------
export async function removeMember(orgSlug: string, membershipId: string): Promise<void> {
  const centre = await authorize(orgSlug, "delete");
  if (!centre || !idSchema.safeParse(membershipId).success) {
    redirect(`${teamPath(orgSlug)}?error=forbidden`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .delete()
    .eq("organization_id", centre.organization.id)
    .eq("id", membershipId)
    .select("id");

  if (error || data.length === 0) {
    // RLS refuses silently (0 rows): last owner, or a role above the caller's.
    if (error) console.error("membership delete failed", { code: error.code });
    redirect(`${memberPath(orgSlug, membershipId)}?error=removeRefused`);
  }
  redirect(`${teamPath(orgSlug)}?notice=removed`);
}

// ---------------------------------------------------------------------------
// Cancel a pending invitation (allowed to whoever may invite)
// ---------------------------------------------------------------------------
export async function cancelInvitation(orgSlug: string, membershipId: string): Promise<void> {
  const centre = await authorize(orgSlug, "create");
  if (!centre || !idSchema.safeParse(membershipId).success) {
    redirect(`${teamPath(orgSlug)}?error=forbidden`);
  }

  const supabase = await createClient();
  const { data: userId, error } = await supabase.rpc("cancel_invitation", {
    p_membership_id: membershipId,
  });
  if (error || !userId) {
    // 42501: not allowed (or not a pending invitation). Anything else is technical.
    const refused = !error || error.code === "42501";
    if (!refused) console.error("cancel failed", { code: error.code });
    redirect(`${teamPath(orgSlug)}?error=${refused ? "forbidden" : "generic"}`);
  }

  // Delete the account if it was only created for this invitation: never
  // confirmed, and no membership left in any centre.
  const admin = createAdminClient();
  const [{ data: account }, { count }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from("memberships").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  if (account.user && !account.user.email_confirmed_at && count === 0) {
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) console.error("unused account not deleted", { code: deleteError.code });
  }

  redirect(`${teamPath(orgSlug)}?notice=cancelled`);
}

// ---------------------------------------------------------------------------
// Correct a member's name (team:update, role the caller may manage)
// ---------------------------------------------------------------------------
export async function updateMemberName(
  orgSlug: string,
  membershipId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update");
  if (!centre || !idSchema.safeParse(membershipId).success) return { error: "common.forbidden" };

  const parsed = memberNameSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_member_name", {
    p_membership_id: membershipId,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName,
  });
  if (error) {
    if (error.code === "42501") return { error: "common.forbidden" };
    console.error("member name update failed", { code: error.code });
    return { error: "common.genericError" };
  }

  redirect(`${memberPath(orgSlug, membershipId)}?notice=nameSaved`);
}

// ---------------------------------------------------------------------------
// Change role
// ---------------------------------------------------------------------------
export async function changeMemberRole(
  orgSlug: string,
  membershipId: string,
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const centre = await authorize(orgSlug, "update");
  if (!centre || !idSchema.safeParse(membershipId).success) return { error: "common.forbidden" };

  const parsed = memberRoleSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const roleError = await checkRole(centre, parsed.data);
  if (roleError) return roleError;
  const role = (await listAssignableRoles(centre.organization.id)).find(
    (r) => r.id === parsed.data.roleId,
  );
  if (!role) return { error: "common.forbidden" };
  const scope = scopeFor(parsed.data, role.kind);

  const supabase = await createClient();
  const { error } = await supabase.rpc("change_member_role", {
    p_membership_id: membershipId,
    p_role_id: role.id,
    ...(scope.company_id ? { p_company_id: scope.company_id } : {}),
    ...(scope.funder_id ? { p_funder_id: scope.funder_id } : {}),
  });
  if (error) return fromMembershipError(error);

  redirect(`${memberPath(orgSlug, membershipId)}?notice=roleChanged`);
}
