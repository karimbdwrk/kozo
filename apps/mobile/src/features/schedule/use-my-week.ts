import { groupByLocalDay, type LocalDate, type ScheduleDay } from "@kozo/shared";
import { useCallback, useEffect, useState } from "react";

import { listMyWeek, SCHEDULE_TIME_ZONE } from "./repository";

type Result = { status: "error" } | { status: "ready"; days: ScheduleDay[] };
type State = { status: "loading" } | Result;

// The result is stored with the week it belongs to: while a new week loads,
// the screen shows "loading" instead of the previous week's cours.
export function useMyWeek(monday: LocalDate) {
  const [loaded, setLoaded] = useState<{ key: string; result: Result } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${monday}#${attempt}`;

  useEffect(() => {
    let active = true;
    listMyWeek(monday)
      .then((sessions) => {
        if (!active) return;
        setLoaded({
          key,
          result: { status: "ready", days: groupByLocalDay(sessions, SCHEDULE_TIME_ZONE) },
        });
      })
      .catch(() => {
        if (active) setLoaded({ key, result: { status: "error" } });
      });
    return () => {
      active = false;
    };
  }, [monday, key]);

  const state: State = loaded?.key === key ? loaded.result : { status: "loading" };
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, reload };
}
