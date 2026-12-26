import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { runAction } from "./actions";
import { REPLAN_MIN_MS } from "./constants";
import { readPrefs } from "./prefs";
import { registerPush } from "./push";
import { replanReminders, clearReminders } from "./reminders";
import { configureNotifications, permissionGranted } from "./setup";
import { useRuntimePrefs } from "@/lib/preferences";
import { qk } from "@/lib/queryKeys";

let lastReplan = 0;
let replanNow: (() => void) | null = null;

/** Plans the phone's reminders again now (after a to-do is saved, so a new reminder time takes effect without reopening the app). */
export const requestReplan = () => replanNow?.();

/** The tap itself, kept until the navigator can show it (a tap that launches the app arrives before any screen exists). */
let waiting: Notifications.NotificationResponse | null = null;

/**
 * A button on a to-do's notification finishes or snoozes it; a tap opens the screen it names (an in-app path set by the server or the
 * reminder planner). If finishing fails, the to-do opens so the person sees it is still there.
 */
async function handle(response: Notifications.NotificationResponse, qc: QueryClient) {
  const handled = await runAction(response, () => {
    void qc.invalidateQueries({ queryKey: qk.tasks });
    requestReplan();
  }).catch(() => false);
  if (handled) return;
  const url = response.notification.request.content.data?.url;
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) return;
  router.push(url as never);
}

/**
 * Keeps notifications in step with the app: sets them up at launch, re-registers the phone and replans the reminders when someone is
 * signed in and the app opens or returns to the foreground, clears them on sign-out, and opens the right screen when one is tapped.
 * Mount once, near the root.
 */
export function useNotificationSync(userId: string | null, ready = true) {
  const qc = useQueryClient();
  const { reminders } = useRuntimePrefs();
  const timing = JSON.stringify(reminders);
  const canOpen = ready && userId !== null;
  const canOpenRef = useRef(canOpen);
  useEffect(() => {
    canOpenRef.current = canOpen;
  }, [canOpen]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    void configureNotifications();
    waiting = Notifications.getLastNotificationResponse();
    // Handled now, so reopening the app doesn't run the same button again.
    if (waiting) Notifications.clearLastNotificationResponse();
    const tap = Notifications.addNotificationResponseReceivedListener((r) => {
      if (canOpenRef.current) void handle(r, qc);
      else waiting = r;
    });
    return () => tap.remove();
  }, [qc]);

  // Signed in and the screens are up: open what a tap asked for while the app was starting (or signed out).
  useEffect(() => {
    if (!canOpen || !waiting) return;
    const response = waiting;
    const timer = setTimeout(() => {
      waiting = null;
      void handle(response, qc);
    }, 100);
    return () => clearTimeout(timer);
  }, [canOpen, qc]);

  // The times were changed, here or on another device, or have just arrived with the account.
  useEffect(() => {
    if (canOpen) requestReplan();
  }, [canOpen, timing]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!userId) {
      lastReplan = 0;
      void clearReminders();
      return;
    }
    async function run(force: boolean) {
      if (!force && Date.now() - lastReplan < REPLAN_MIN_MS) return;
      lastReplan = Date.now();
      const prefs = await readPrefs(userId!);
      // Switched on in the app but turned off later in the system settings: treat it as off until they come back and enable it.
      if (prefs.enabled && !(await permissionGranted())) return;
      if (prefs.enabled) void registerPush();
      await replanReminders(prefs);
    }
    void run(true).catch(() => undefined);
    replanNow = () => void run(true).catch(() => undefined);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void run(false).catch(() => undefined);
    });
    return () => {
      sub.remove();
      replanNow = null;
    };
  }, [userId]);
}
