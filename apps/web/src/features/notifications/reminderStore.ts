/**
 * What this browser has already done about each reminder, kept in localStorage so every open tab agrees: which were shown as a browser
 * notification, and which timed to-dos were dismissed or snoozed (and until when). Holds ids and times only, never a to-do's text.
 */
const KEY = "naazhi_reminders";
const KEEP_MS = 2 * 86_400_000;

type Entry = { at: number; shown?: true; until?: number };
export type ReminderState = Record<string, Entry>;

export function readReminderState(): ReminderState {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as ReminderState) : {};
  } catch {
    return {};
  }
}

function write(change: (s: ReminderState) => void) {
  const s = readReminderState();
  change(s);
  const old = Date.now() - KEEP_MS;
  for (const k of Object.keys(s)) if (!(s[k]!.at > old)) delete s[k];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: at worst a reminder shows again after a reload */
  }
}

/** True for the one tab that gets to show this reminder. */
export function claim(id: string): boolean {
  if (readReminderState()[id]?.shown) return false;
  write((s) => void (s[id] = { ...s[id], at: Date.now(), shown: true }));
  return true;
}

/** Puts a card away: for good (`until` 0) or until a moment. */
export const setAside = (id: string, until: number) => write((s) => void (s[id] = { at: Date.now(), until }));
