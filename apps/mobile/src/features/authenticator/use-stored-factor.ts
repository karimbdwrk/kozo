import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";

import { readStoredFactor, type StoredFactor } from "./kozo-authenticator";

// The secret this app keeps for the signed-in user, if any.
export function useStoredFactor() {
  const [state, setState] = useState<
    { status: "loading" } | { status: "ready"; factor: StoredFactor | null }
  >({ status: "loading" });

  const reload = useCallback(() => {
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const factor = session ? await readStoredFactor(session.user.id) : null;
      setState({ status: "ready", factor });
    })();
  }, []);

  useEffect(reload, [reload]);
  return { state, reload };
}
