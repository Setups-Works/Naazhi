import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";

import { readPrefs, writeDeviceChoice, writePrefs } from "./prefs";
import { registerPush } from "./push";
import { replanReminders } from "./reminders";
import { askPermission, permissionGranted } from "./setup";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Palette } from "@/constants/theme";
import { track } from "@/features/analytics";

/** Who has been asked since the app was launched: once each time it is opened, never again on every screen change. */
let askedFor: string | null = null;

async function turnOn(userId: string) {
  await writeDeviceChoice(true);
  const next = { ...(await readPrefs(userId)), enabled: true };
  await writePrefs(userId, next);
  void registerPush();
  await replanReminders(next).catch(() => undefined);
  track("notifications_enabled");
}

/**
 * Asks a signed-in person who doesn't have notifications on to turn them on. "Turn on" shows the system's permission dialog; when the
 * system has already been told no, it opens the phone's settings instead and switches reminders on once they come back having allowed.
 */
export function EnablePrompt({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const inSettings = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web" || askedFor === userId) return;
    let stop = false;
    // A moment after the screen appears, so it doesn't arrive on top of the launch animation.
    const timer = setTimeout(async () => {
      const [prefs, granted] = await Promise.all([readPrefs(userId), permissionGranted()]);
      if (stop || (prefs.enabled && granted)) return;
      askedFor = userId;
      setOpen(true);
      track("notifications_prompt_shown");
    }, 1500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [userId]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !inSettings.current) return;
      inSettings.current = false;
      void permissionGranted().then((granted) => (granted ? turnOn(userId) : undefined));
    });
    return () => sub.remove();
  }, [userId]);

  async function allow() {
    setBusy(true);
    if (await askPermission()) await turnOn(userId);
    else {
      inSettings.current = true;
      await Linking.openSettings().catch(() => undefined);
    }
    setBusy(false);
    setOpen(false);
  }

  return (
    <Sheet visible={open} onClose={() => setOpen(false)} title="Turn on notifications">
      <AppText variant="body" color={Palette.fgMuted}>
        Get your to-dos and events 10 minutes before and on the time, plus your morning list and messages.
      </AppText>
      <Button title="Turn on" icon="bell" loading={busy} onPress={() => void allow()} />
      <Button title="Not now" kind="ghost" onPress={() => setOpen(false)} />
    </Sheet>
  );
}
