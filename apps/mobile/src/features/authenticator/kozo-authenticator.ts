import { authErrorMessageKey, totpCode } from "@kozo/shared";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";

import { supabase } from "@/lib/supabase";

// The Kozo app as the user's authenticator.
//
// The app enrolls a Supabase TOTP factor itself and keeps its secret in the
// phone's secure storage (Keychain / Keystore, this device only, not backed
// up). It can then:
// - pass the 2FA step of the app without the user typing anything;
// - show the 6-digit code to sign in on the website.
//
// The secret is kept after signing out (otherwise the user could not sign in
// again). Losing the phone means resetting 2FA through support, as with any
// authenticator app.

const storedSchema = z.object({ factorId: z.string().min(1), secret: z.string().min(16) });
export type StoredFactor = z.infer<typeof storedSchema>;

// SecureStore keys allow alphanumerics, ".", "-" and "_": a uuid fits.
const keyFor = (userId: string) => `kozo.totp.${userId}`;
const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export async function readStoredFactor(userId: string): Promise<StoredFactor | null> {
  try {
    const raw = await SecureStore.getItemAsync(keyFor(userId), STORE_OPTIONS);
    if (!raw) return null;
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function writeStoredFactor(userId: string, factor: StoredFactor): Promise<void> {
  await SecureStore.setItemAsync(keyFor(userId), JSON.stringify(factor), STORE_OPTIONS);
}

async function clearStoredFactor(userId: string): Promise<void> {
  await SecureStore.deleteItemAsync(keyFor(userId), STORE_OPTIONS);
}

async function currentUserId(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user.id ?? null;
}

export type Result = { ok: true } | { ok: false; error: string };

// Creates a factor whose secret stays in this app, and verifies it right away
// (the session becomes aal2). Allowed at aal1 when the user has no verified
// factor yet, or at aal2 to add the app next to another authenticator.
export async function enrollKozoAuthenticator(): Promise<Result> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "common.genericError" };

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { ok: false, error: authErrorMessageKey(listError.code) };
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  // Friendly names must be unique per user: one per phone setup.
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Kozo",
    friendlyName: `Application Kozo ${new Date().toISOString()}`,
  });
  if (error) return { ok: false, error: authErrorMessageKey(error.code) };

  const stored = { factorId: data.id, secret: data.totp.secret };
  try {
    await writeStoredFactor(userId, stored);
  } catch {
    await supabase.auth.mfa.unenroll({ factorId: data.id });
    return { ok: false, error: "authenticator.errors.storage" };
  }

  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
    factorId: stored.factorId,
    code: totpCode(stored.secret, Date.now()),
  });
  if (verifyError) {
    await supabase.auth.mfa.unenroll({ factorId: data.id });
    await clearStoredFactor(userId);
    return { ok: false, error: authErrorMessageKey(verifyError.code) };
  }
  return { ok: true };
}

// Passes the 2FA step with the secret kept on this phone, if any.
// Returns false when the user has to type a code (no secret here, or the
// factor was removed, e.g. after a reset by support).
export async function verifyWithKozoAuthenticator(): Promise<boolean> {
  const userId = await currentUserId();
  if (!userId) return false;
  const stored = await readStoredFactor(userId);
  if (!stored) return false;

  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (!factors?.totp.some((f) => f.id === stored.factorId)) {
    await clearStoredFactor(userId);
    return false;
  }
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: stored.factorId,
    code: totpCode(stored.secret, Date.now()),
  });
  return !error;
}

// Manual code (from another authenticator app): try each verified factor,
// since the user may have several (another app and this one).
export async function verifyTypedCode(code: string): Promise<Result> {
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { ok: false, error: authErrorMessageKey(listError.code) };
  if (factors.totp.length === 0) return { ok: false, error: "common.genericError" };

  let lastCode: string | undefined;
  for (const factor of factors.totp) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (!error) return { ok: true };
    lastCode = error.code;
    // Only a wrong code is worth trying on the next factor.
    if (error.code !== "mfa_verification_failed") break;
  }
  return { ok: false, error: authErrorMessageKey(lastCode) };
}
