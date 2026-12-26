import type * as ClarityModule from "@microsoft/react-native-clarity";
import { mobileEnv } from "@/config/env";
import { getRuntimePrefs } from "@/lib/preferences";

/**
 * Microsoft Clarity (session replay and heatmaps) for the phone, signed-in shell only. Off until EXPO_PUBLIC_CLARITY_PROJECT_ID is set, and off for
 * anyone who turned "Share anonymous usage" off. Set the Clarity project's masking to Strict (Clarity → Settings → Masking) so typed and
 * written text is never recorded. Never pass content, names or emails as tags or events. Needs a native build (not Expo Go): without the module every call does nothing.
 */
// Loaded with a guard, not a plain import: the library throws while it loads when the build has no Clarity in it, which would stop the whole app.
let Clarity: typeof ClarityModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Clarity = require("@microsoft/react-native-clarity") as typeof ClarityModule;
} catch {
  /* not in this build: everything below does nothing */
}

const on = () => getRuntimePrefs().analytics && !!mobileEnv.clarityProjectId;
const safe = (run: (c: typeof ClarityModule) => unknown) => {
  if (!Clarity) return;
  try {
    void Promise.resolve(run(Clarity)).catch(() => undefined);
  } catch {
    /* native module not in this build */
  }
};

let started = false;

/** Start, pause or resume recording to match the person's setting. Safe to call again. */
export function syncClarity() {
  const id = mobileEnv.clarityProjectId;
  if (!id) return;
  if (on()) {
    if (!started) {
      started = true;
      safe((c) => c.initialize(id, { logLevel: __DEV__ ? c.LogLevel.Verbose : c.LogLevel.None }));
    } else safe((c) => c.resume());
  } else if (started) safe((c) => c.pause());
}

export function clarityIdentify(userId: string | null, plan: string | null) {
  if (!on() || !userId) return;
  safe((c) => c.setCustomUserId(userId));
  safe((c) => c.setCustomTag("plan", plan ?? "none"));
  safe((c) => c.setCustomTag("platform", "app"));
}

export const clarityEvent = (name: string) => {
  if (on()) safe((c) => c.sendCustomEvent(name));
};

const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{4,}/gi;
export const clarityScreen = (pathname: string) => {
  if (on()) safe((c) => c.setCurrentScreenName(pathname.replace(ID, ":id")));
};
