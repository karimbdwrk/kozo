import { useCallback, useEffect, useState } from "react";

import { getMyProfile, type MyProfile } from "./repository";

type State = { status: "loading" } | { status: "error" } | { status: "ready"; profile: MyProfile };

export function useMyProfile() {
  const [state, setState] = useState<State>({ status: "loading" });

  const fetchProfile = useCallback(() => {
    getMyProfile()
      .then((profile) => setState({ status: "ready", profile }))
      .catch(() => setState({ status: "error" }));
  }, []);

  // Initial load: the state already starts as "loading".
  useEffect(fetchProfile, [fetchProfile]);

  const reload = useCallback(() => {
    setState({ status: "loading" });
    fetchProfile();
  }, [fetchProfile]);

  return { state, reload };
}
