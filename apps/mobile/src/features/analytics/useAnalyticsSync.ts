import { useEffect } from "react";
import { usePathname } from "expo-router";
import { useRuntimePrefs } from "@/lib/preferences";
import { setApiListener } from "@untitled/api-client";
import { actionReporter } from "@untitled/logic";
import { identify, syncAnalytics, track, trackScreen } from "./index";

/** Screen views, the signed-in person's id and plan, and the "Share anonymous usage" setting for Firebase Analytics. Call once in the signed-in shell. */
export function useAnalyticsSync(userId: string | null, plan: string | null) {
  const pathname = usePathname();
  const { analytics } = useRuntimePrefs();
  // Every action goes through our API: count them all from there, only while the signed-in shell is open.
  useEffect(() => {
    setApiListener(actionReporter((e) => track(e.name, e.params)));
    return () => setApiListener(null);
  }, []);
  useEffect(() => {
    syncAnalytics();
  }, [analytics]);
  useEffect(() => {
    identify(userId, { plan: plan ?? "none" });
  }, [userId, plan, analytics]);
  useEffect(() => {
    if (userId) trackScreen(pathname);
  }, [pathname, userId]);
}
