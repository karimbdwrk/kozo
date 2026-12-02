import {
  needsMfaRequirement,
  resolveAuthStep,
  toAuthenticatorLevel,
  type AuthStep,
} from "@kozo/shared";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { z } from "zod";

import { supabase } from "@/lib/supabase";

type AuthContextValue = { loading: boolean; step: AuthStep };

const AuthContext = createContext<AuthContextValue>({ loading: true, step: "sign-in" });

async function computeStep(): Promise<AuthStep> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return "sign-in";

  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const currentLevel = toAuthenticatorLevel(data?.currentLevel);
  const nextLevel = toAuthenticatorLevel(data?.nextLevel);
  return resolveAuthStep({
    hasSession: true,
    currentLevel,
    nextLevel,
    mfaRequired: needsMfaRequirement(currentLevel, nextLevel) ? await fetchMfaRequired() : true,
  });
}

// public.mfa_required(); any error or unexpected answer counts as "required".
async function fetchMfaRequired(): Promise<boolean> {
  const { data, error } = await supabase.rpc("mfa_required");
  const parsed = z.boolean().safeParse(data);
  return error || !parsed.success ? true : parsed.data;
}

// Tracks where the user is in the flow: sign in -> TOTP (when required) -> app.
// Routing uses it to show only the allowed screens; the database enforces
// the same rule (RLS, private.is_aal2), so this is UX, not the security boundary.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<AuthContextValue>({ loading: true, step: "sign-in" });

  useEffect(() => {
    let active = true;
    const refresh = () => {
      computeStep()
        .then((step) => active && setValue({ loading: false, step }))
        .catch(() => active && setValue({ loading: false, step: "sign-in" }));
    };

    refresh();
    // Defer: calling Supabase inside the callback itself can deadlock the auth lock.
    const { data } = supabase.auth.onAuthStateChange(() => {
      setTimeout(refresh, 0);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
