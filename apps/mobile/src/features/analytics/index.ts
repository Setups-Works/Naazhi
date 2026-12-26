import type * as Firebase from "@react-native-firebase/analytics";
import { getRuntimePrefs } from "@/lib/preferences";
import { clarityEvent, clarityIdentify, clarityScreen, syncClarity } from "./clarity";

/**
 * Firebase Analytics for the phone. Needs the Firebase files at build time (see app.config.js); without them the native module is absent and
 * every call here quietly does nothing. Off for anyone who turned "Share anonymous usage" off. Never pass note, journal, chat or file content,
 * names or emails as parameters.
 */
type Params = Record<string, string | number | boolean>;

/**
 * Loaded with a guard, not a plain import: the library throws while it loads when a build has no Firebase in it, which would stop the whole
 * app from starting.
 */
let firebase: typeof Firebase | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  firebase = require("@react-native-firebase/analytics") as typeof Firebase;
} catch {
  /* not in this build: everything below does nothing */
}

const on = () => getRuntimePrefs().analytics;
const safe = (run: (fb: typeof Firebase) => unknown) => {
  if (!firebase) return;
  try {
    void Promise.resolve(run(firebase)).catch(() => undefined);
  } catch {
    /* native module not in this build */
  }
};

/** Start or stop collecting to match the person's setting. */
export const syncAnalytics = () => {
  safe((fb) => fb.setAnalyticsCollectionEnabled(fb.getAnalytics(), on()));
  syncClarity();
};

export function identify(userId: string | null, props: Record<string, string | null> = {}) {
  if (!on()) return;
  clarityIdentify(userId, props.plan ?? null);
  safe((fb) => fb.setUserId(fb.getAnalytics(), userId));
  if (userId) safe((fb) => fb.setUserProperties(fb.getAnalytics(), props));
}

export function track(name: string, params: Params = {}) {
  if (on()) {
    clarityEvent(name);
    safe((fb) => fb.logEvent(fb.getAnalytics(), name, params));
  }
}

const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{4,}/gi;
/** A screen view with ids removed from the path (/note/<uuid> reports as /note/:id). */
export function trackScreen(pathname: string) {
  if (on()) clarityScreen(pathname);
  if (on()) safe((fb) => fb.logScreenView(fb.getAnalytics(), { screen_name: pathname.replace(ID, ":id"), screen_class: "expo-router" }));
}
