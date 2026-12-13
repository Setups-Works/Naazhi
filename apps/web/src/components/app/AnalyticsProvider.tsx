"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useBilling } from "../../features/billing/queries";
import { setApiListener } from "@untitled/api-client";
import { actionReporter } from "@untitled/logic/actionEvent";
import { identify, syncAnalytics, track, trackPage } from "../../lib/analytics";

/** Page views, actions and the person's plan for Firebase Analytics, inside the signed-in app only. Renders nothing. */
export default function AnalyticsProvider({ userId }: { userId: string }) {
  const pathname = usePathname();
  const plan = useBilling().data?.plan?.id ?? "none";
  // Every action the person takes goes through our API: count them all from there, only while the signed-in app is open.
  useEffect(() => {
    setApiListener(actionReporter((e) => void track(e.name, e.params)));
    return () => setApiListener(null);
  }, []);
  useEffect(() => {
    void syncAnalytics().then(() => identify(userId, { plan }));
  }, [userId, plan]);
  useEffect(() => {
    void trackPage(pathname);
  }, [pathname]);
  return null;
}
