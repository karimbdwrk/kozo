"use server";

import { inviteMemberSchema, memberRoleSchema, type MemberRoleInput } from "@kozo/shared";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fromZodError, type ActionState } from "@/features/auth/action-state";
import { can, requireCentre, type CentreContext } from "@/features/centres/queries";
import { sendEmail } from "@/lib/email/send";
import { confirmUrl, siteOrigin } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { addedToCentreEmail } from "./emails";
import { listAssignableRoles } from "./queries";

// Team actions. Each one: authorize (membership, MFA, permission), validate
// (zod), then write AS THE USER so RLS checks again. The secret key is only
// used for what RLS cannot do: creating the invited account (Supabase Auth).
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

// Someone whose account is already confirmed gets our own e-mail: a sign-in
// link, plus a one-time "choose my password" link (they may have confirmed an
// earlier invitation without ever setting a password). Returns false when the
// e-mail could not be sent.
async function notifyExistingAccount(params: {
  admin: ReturnType<typeof createAdminClient>;
  email: string;
  centreName: string;
  origin: string;
}): Promise<boolean> {
  const link = await params.admin.auth.admin.generateLink({
    type: "recovery",
    email: params.email,
  });
  if (link.error) {
    console.error("password link failed", { code: link.error.code });
    return false;
  }
  const tokenHash = encodeURIComponent(link.data.properties.hashed_token);
  return sendEmail(
    addedToCentreEmail({
      to: params.email,
      centreName: params.centreName,
      loginUrl: `${params.origin}/login`,
      setPasswordUrl: `${params.origin}/auth/confirm?token_hash=${tokenHash}&type=recovery&next=${encodeURIComponent("/set-password")}`,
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

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    console.error("invite unavailable: SUPABASE_SECRET_KEY is not configured");
    return { error: "common.genericError" };
  }

  const origin = await siteOrigin();
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  // New or not-yet-confirmed account: Supabase (re)sends the invitation.
  // Confirmed account: Supabase refuses ("email_exists"), we notify them.
  const invite = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: confirmUrl(origin, "/set-password"),
  });

  let userId: string;
  let notifyExisting = false;
  if (!invite.error) {
    userId = invite.data.user.id;
  } else if (invite.error.code === "email_exists" && existing) {
    userId = existing.id;
    notifyExisting = true;
  } else if (invite.error.code === "over_email_send_rate_limit") {
    return { error: "auth.errors.tooManyRequests" };
  } else {
    console.error("invite failed", { code: invite.error.code });
    return { error: "common.genericError" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("memberships").insert({
    organization_id: centre.organization.id,
    user_id: userId,
    role_id: role.id,
    status: "invited",
    ...scopeFor(parsed.data, role.kind),
  });

  if (error) {
    // Do not leave an account behind if it was created for this invitation.
    if (!existing) await admin.auth.admin.deleteUser(userId);
    return fromMembershipError(error);
  }

  if (notifyExisting) {
    const sent = await notifyExistingAccount({
      admin,
      email,
      centreName: centre.organization.name,
      origin,
    });
    if (!sent) redirect(`${teamPath(orgSlug)}?notice=invitedEmailFailed`);
  }

  // Same outcome whether the address already had an account or not.
  redirect(`${teamPath(orgSlug)}?notice=invited`);
}

// ---------------------------------------------------------------------------
// Resend an invitation (pending memberships only)
// ---------------------------------------------------------------------------
export async function resendInvitation(orgSlug: string, membershipId: string): Promise<void> {
  const centre = await authorize(orgSlug, "create");
  if (!centre || !idSchema.safeParse(membershipId).success) {
    redirect(`${teamPath(orgSlug)}?error=forbidden`);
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

  const origin = await siteOrigin();
  const admin = createAdminClient();
  const invite = await admin.auth.admin.inviteUserByEmail(member.email, {
    redirectTo: confirmUrl(origin, "/set-password"),
  });

  if (invite.error?.code === "email_exists") {
    // The account is confirmed: sign-in link + "choose my password" link.
    const sent = await notifyExistingAccount({
      admin,
      email: member.email,
      centreName: centre.organization.name,
      origin,
    });
    if (!sent) redirect(`${memberPath(orgSlug, membershipId)}?error=emailFailed`);
  } else if (invite.error) {
    const reason = invite.error.code === "over_email_send_rate_limit" ? "rateLimited" : "generic";
    if (reason === "generic") console.error("invite resend failed", { code: invite.error.code });
    redirect(`${memberPath(orgSlug, membershipId)}?error=${reason}`);
  }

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
