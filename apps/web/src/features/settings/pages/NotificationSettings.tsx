"use client";
import { clockLabel, LEAD_CHOICES, leadLabel, type ReminderSettings } from "@untitled/logic";
import { useState, useSyncExternalStore } from "react";
import { Switch } from "@/components/ui/switch";
import type { Prefs } from "../../../lib/prefs";
import { reminderTimes } from "../../../lib/tasks";
import { SettingsRow, SettingsSection } from "../ui";
import { usePrefsSave } from "../usePrefsSave";

const SELECT = "h-9 rounded-ctl border bg-raised px-3 text-[14px] text-ink outline-none focus-visible:border-line-3";

type Permission = "desktop" | "none" | NotificationPermission;
const readPermission = (): Permission => (window.naazhiDesktop ? "desktop" : typeof Notification === "undefined" ? "none" : Notification.permission);
const onFocus = (f: () => void) => {
  window.addEventListener("focus", f);
  return () => window.removeEventListener("focus", f);
};

function TimeSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <select className={SELECT} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {reminderTimes(value).map((t) => (
        <option key={t} value={t}>
          {clockLabel(t)}
        </option>
      ))}
    </select>
  );
}

/** Notifications: whether this browser shows reminders, and when they arrive on every device. */
export default function NotificationSettings({ prefs: initial }: { prefs: Prefs }) {
  const { prefs, change, error } = usePrefsSave(initial);
  const [, setAsked] = useState(0);
  const permission = useSyncExternalStore<Permission>(onFocus, readPermission, () => "default");
  const r = prefs.reminders;
  const set = (patch: Partial<ReminderSettings>) => change({ reminders: { ...r, ...patch } });

  async function toggleBrowser(on: boolean) {
    if (on && permission !== "granted") {
      const answer = await Notification.requestPermission().catch(() => "denied" as const);
      setAsked((n) => n + 1); // read the browser's answer again
      if (answer !== "granted") return;
    }
    await change({ webBrief: on });
  }

  return (
    <>
      <SettingsSection title="This device">
        {permission === "desktop" ? (
          <SettingsRow title="Desktop notifications" description="Reminders show as system notifications, even with the window closed. Turn them off in your computer’s notification settings." />
        ) : (
          <SettingsRow
            title="Browser notifications"
            description={
              permission === "denied"
                ? "Your browser is blocking these. Open the padlock in the address bar to allow them."
                : permission === "none"
                  ? "This browser can’t show notifications. Reminders for to-dos with a time still show on the page."
                  : "Reminders show while Naazhi is open in a tab."
            }
          >
            <Switch
              checked={prefs.webBrief && permission === "granted"}
              disabled={permission === "denied" || permission === "none"}
              onCheckedChange={(v) => void toggleBrowser(v)}
              aria-label="Browser notifications"
            />
          </SettingsRow>
        )}
      </SettingsSection>

      <SettingsSection title="Reminders" note="On all your devices">
        <SettingsRow title="Morning summary" description="What is due today and what is overdue.">
          <TimeSelect label="Morning summary time" value={r.summaryTime} onChange={(summaryTime) => set({ summaryTime })} />
        </SettingsRow>
        <SettingsRow title="Before a set time" description="An early alert for to-dos and events. There is always one on the time too.">
          <select className={SELECT} aria-label="Early alert" value={r.leadMinutes} onChange={(e) => set({ leadMinutes: Number(e.target.value) })}>
            {LEAD_CHOICES.map((m) => (
              <option key={m} value={m}>
                {leadLabel(m)}
              </option>
            ))}
          </select>
        </SettingsRow>
        <SettingsRow title="Evening check" description="At 6:00 PM, what is still open today.">
          <Switch checked={r.evening} onCheckedChange={(evening) => set({ evening })} aria-label="Evening check" />
        </SettingsRow>
        <SettingsRow title="Weekly review" description="On Sunday at 5:00 PM, what the coming week holds.">
          <Switch checked={r.weekly} onCheckedChange={(weekly) => set({ weekly })} aria-label="Weekly review" />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Journal">
        <SettingsRow title="Journal time" description="When to be reminded to write, on days without an entry.">
          <TimeSelect label="Journal reminder time" value={r.journalTime} onChange={(journalTime) => set({ journalTime })} />
        </SettingsRow>
        <SettingsRow title="Remind me on computers too" description="Your phone has its own switch in the app’s settings.">
          <Switch checked={r.journalOnComputer} onCheckedChange={(journalOnComputer) => set({ journalOnComputer })} aria-label="Journal reminder on computers" />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Quiet hours">
        <SettingsRow title="Quiet hours" description="Hold reminders back, except to-dos you gave a time.">
          <Switch checked={r.quiet} onCheckedChange={(quiet) => set({ quiet })} aria-label="Quiet hours" />
        </SettingsRow>
        {r.quiet && (
          <SettingsRow title="From and until">
            <TimeSelect label="Quiet hours start" value={r.quietFrom} onChange={(quietFrom) => set({ quietFrom })} />
            <TimeSelect label="Quiet hours end" value={r.quietTo} onChange={(quietTo) => set({ quietTo })} />
          </SettingsRow>
        )}
      </SettingsSection>
      {error && (
        <p className="form-err" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
