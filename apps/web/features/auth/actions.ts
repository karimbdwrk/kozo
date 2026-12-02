"use server";

import {
  forgotPasswordSchema,
  invitationLinkSchema,
  safeRedirectPath,
  setPasswordSchema,
  signInSchema,
  signUpSchema,
  totpCodeSchema,
} from "@kozo/shared";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/guards";
import { writeOwnName } from "@/lib/profile-name";
import { confirmUrl, siteOrigin } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

import { fromAuthError, fromZodError, type ActionState } from "./action-state";

const TOTP_ISSUER = "Kozo";

// Supabase returns the QR code as a raw, unencoded SVG data URL (with a trailing
// newline), which next/image rejects. Re-encode it into a valid data URL.
const RAW_SVG_PREFIX = /^data:image\/svg\+xml;(?:charset=)?utf-8,/;

function toQrCodeDataUrl(qrCode: string): string {
  const svg = qrCode.replace(RAW_SVG_PREFIX, "").trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ---------------------------------------------------------------------------
// Sign in / sign up / password
// ---------------------------------------------------------------------------

export async function signIn(_prev: ActionState, input: unknown): Promise<ActionState> {
  const parsed = signInSchema.extend({ next: z.string().optional() }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return fromAuthError(error);

  // The proxy then routes to TOTP setup or verification (mandatory).
  redirect(safeRedirectPath(parsed.data.next));
}

export async function signUp(_prev: ActionState, input: unknown): Promise<ActionState> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: confirmUrl(await siteOrigin(), "/onboarding"),
      // Display data only: never used for authorization.
      data: { first_name: parsed.data.firstName, last_name: parsed.data.lastName },
    },
  });
  // An already-registered email gets the same answer (no account enumeration).
  if (error && error.code !== "user_already_exists") return fromAuthError(error);

  redirect("/check-email");
}

export async function requestPasswordReset(
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: confirmUrl(await siteOrigin(), "/set-password"),
  });
  // Same answer whether or not the account exists; only rate limits are surfaced.
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
    return fromAuthError(error);
  }

  redirect("/check-email");
}

export async function setPassword(_prev: ActionState, input: unknown): Promise<ActionState> {
  const user = await requireUser();
  const parsed = setPasswordSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fromAuthError(error);

  // The person confirms their own name (see lib/profile-name.ts).
  await writeOwnName(user.id, {
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName,
  });

  redirect("/");
}

// Invitation link: the one-time token is only used here, when the person
// clicks "Activer mon accès" (mail scanners that open links cannot use it up).
export async function acceptInvitation(formData: FormData): Promise<void> {
  const parsed = invitationLinkSchema.safeParse({
    tokenHash: formData.get("tokenHash"),
    type: formData.get("type"),
  });
  if (!parsed.success) redirect("/auth/error");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type: parsed.data.type,
    token_hash: parsed.data.tokenHash,
  });
  if (error) redirect("/auth/error");

  // The proxy sends them to TOTP verification first if they already have it.
  redirect("/set-password");
}

// Signs out this browser only: the Kozo app on the phone stays signed in.
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

// ---------------------------------------------------------------------------
// TOTP (mandatory for everyone)
// ---------------------------------------------------------------------------

// Creates a new, unverified TOTP factor and returns its QR code and secret.
export async function startMfaEnrollment(): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return fromAuthError(listError);
  if (factors.totp.length > 0) redirect("/");

  // Abandoned attempts leave unverified factors: remove them first.
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (unenrollError) return fromAuthError(unenrollError);
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: TOTP_ISSUER,
    friendlyName: TOTP_ISSUER,
  });
  if (error) return fromAuthError(error);

  return {
    error: null,
    data: {
      factorId: data.id,
      qrCode: toQrCodeDataUrl(data.totp.qr_code),
      secret: data.totp.secret,
    },
  };
}

const enrollVerifySchema = totpCodeSchema.extend({ factorId: z.uuid() });

export async function confirmMfaEnrollment(
  _prev: ActionState,
  input: unknown,
): Promise<ActionState> {
  await requireUser();
  const parsed = enrollVerifySchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factorId,
    code: parsed.data.code,
  });
  if (error) return fromAuthError(error);

  // The session is now aal2.
  redirect("/");
}

export async function verifyMfa(_prev: ActionState, input: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = totpCodeSchema.extend({ next: z.string().optional() }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return fromAuthError(listError);
  if (factors.totp.length === 0) redirect("/mfa/enroll");

  // A user may have several authenticators (the Kozo app and another app):
  // the code matches only one of them, so try each. Only a wrong code is worth
  // trying on the next one (not a rate limit).
  let lastError: { code?: string | undefined } | null = null;
  for (const factor of factors.totp) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: parsed.data.code,
    });
    if (!error) redirect(safeRedirectPath(parsed.data.next));
    lastError = error;
    if (error.code !== "mfa_verification_failed") break;
  }
  return fromAuthError(lastError);
}
