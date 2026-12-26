import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

import { setRefreshTask } from "./background";
import { saveClock } from "./store";
import { clearWidgets, syncWidgets } from "./sync";
import { useRuntimePrefs } from "@/lib/preferences";
import { qk } from "@/lib/queryKeys";

/** A to-do was ticked on a widget: the app's own lists show it too. */
const reread = (qc: QueryClient) => Promise.all([qc.invalidateQueries({ queryKey: qk.tasks }), qc.invalidateQueries({ queryKey: qk.widgets })]);

/**
 * Keeps the home-screen widgets in step with the app: refreshes them when someone is signed in and the app opens, comes back or is left
 * (which is when they are looked at), and wipes them on sign-out. Until the stored
 * session is read (`ready`) nothing happens: "not signed in yet" must not wipe the widgets, nor what was ticked on them. Mount once, near
 * the root. Widgets exist only on iOS and Android.
 */
export function useWidgetSync(signedIn: boolean, ready: boolean) {
  const { timeFormat } = useRuntimePrefs();
  const qc = useQueryClient();
  useEffect(() => {
    if (Platform.OS === "web" || !ready) return;
    void setRefreshTask(signedIn);
    if (!signedIn) {
      void clearWidgets().catch(() => undefined);
      return;
    }
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" || state === "background") void syncWidgets({ leaving: state === "background" })
        .then((saved) => (saved ? reread(qc) : undefined))
        .catch(() => undefined);
    });
    return () => sub.remove();
  }, [signedIn, ready, qc]);
  // The first refresh of a session, and again when the clock's format is changed: the widgets write times too.
  useEffect(() => {
    if (Platform.OS === "web" || !ready || !signedIn) return;
    void saveClock(timeFormat)
      .then(() => syncWidgets({ force: true }))
      .then((saved) => (saved ? reread(qc) : undefined))
      .catch(() => undefined);
  }, [signedIn, ready, timeFormat, qc]);
}
