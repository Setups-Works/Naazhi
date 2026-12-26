/**
 * When reminders arrive, chosen once for the whole account (profiles.preferences.reminders) so the web, the desktop app and the phone
 * agree. Whether a device shows them at all, and about what, stays a choice per device.
 */
export type ReminderSettings = {
  /** The morning summary of what is due, "HH:MM" on the device's own clock. */
  summaryTime: string;
  /** The nudge to write in the journal. */
  journalTime: string;
  /** How long before a set time the early alert comes; 0 for only the alert on the time. */
  leadMinutes: number;
  /** An early-evening look at what is still open today. */
  evening: boolean;
  /** On Sunday afternoon, what the coming week holds. */
  weekly: boolean;
  /** During quiet hours only to-dos with a time the person set come through. */
  quiet: boolean;
  quietFrom: string;
  quietTo: string;
  /** The journal nudge on computers too (the phone has its own switch). */
  journalOnComputer: boolean;
};

export const LEAD_CHOICES = [0, 5, 10, 15, 30, 60] as const;

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  summaryTime: "08:00",
  journalTime: "21:00",
  leadMinutes: 10,
  evening: false,
  weekly: false,
  quiet: false,
  quietFrom: "22:00",
  quietTo: "07:00",
  journalOnComputer: false,
};

/** Fixed moments of the optional reminders. */
export const EVENING_TIME = "18:00";
export const WEEKLY_TIME = "17:00";
export const SNOOZE_MINUTES = 10;

const isClock = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function cleanReminderSettings(v: unknown): ReminderSettings {
  const o = (v && typeof v === "object" ? v : {}) as Partial<ReminderSettings>;
  const d = DEFAULT_REMINDER_SETTINGS;
  return {
    summaryTime: isClock(o.summaryTime) ? o.summaryTime : d.summaryTime,
    journalTime: isClock(o.journalTime) ? o.journalTime : d.journalTime,
    leadMinutes: (LEAD_CHOICES as readonly unknown[]).includes(o.leadMinutes) ? (o.leadMinutes as number) : d.leadMinutes,
    evening: o.evening === true,
    weekly: o.weekly === true,
    quiet: o.quiet === true,
    quietFrom: isClock(o.quietFrom) ? o.quietFrom : d.quietFrom,
    quietTo: isClock(o.quietTo) ? o.quietTo : d.quietTo,
    journalOnComputer: o.journalOnComputer === true,
  };
}

const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** Does this moment fall in the quiet hours? They may run over midnight; the same start and end means none. */
export function inQuietHours(at: number, s: Pick<ReminderSettings, "quiet" | "quietFrom" | "quietTo">): boolean {
  if (!s.quiet) return false;
  const d = new Date(at);
  const m = d.getHours() * 60 + d.getMinutes();
  const from = minutes(s.quietFrom);
  const to = minutes(s.quietTo);
  return from <= to ? m >= from && m < to : m >= from || m < to;
}

export const leadLabel = (m: number) => (m === 0 ? "Only on the time" : m === 60 ? "1 hour before" : `${m} minutes before`);
/** "in 10 minutes", "in 1 hour" */
export const leadWords = (m: number) => (m === 60 ? "1 hour" : `${m} minutes`);
