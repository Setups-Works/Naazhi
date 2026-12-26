/**
 * YouDo: things Naazhi does on its own, at set times or when an email arrives. The rules here are pure (when one runs next, how that is
 * said, what a plan allows) and shared by the server, the web and the phone app.
 */
export const YOUDO_LIMITS = { running: 3, runsPerMonth: 100, total: 30, title: 120, instruction: 2000 } as const;

export const YOUDO_REPEATS = ["daily", "weekdays", "weekly", "monthly"] as const;
export type YouDoRepeat = (typeof YOUDO_REPEATS)[number];
export const REPEAT_LABELS: Record<YouDoRepeat, string> = { daily: "Every day", weekdays: "Every weekday", weekly: "Every week", monthly: "Every month" };

export const YOUDO_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type YouDoDay = (typeof YOUDO_DAYS)[number];
export const DAY_NAMES: Record<YouDoDay, string> = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };

/** What a YouDo may look at. Only what the person ticked is read, and only while it runs; it is then sent to the AI that writes the result. */
export const YOUDO_READS = [
  { id: "tasks", label: "To-dos", note: "Open ones, and what you finished in the last week" },
  { id: "journal", label: "Journal", note: "Your entries of the last 7 days" },
  { id: "notes", label: "Notes", note: "The ones you changed last" },
  { id: "news", label: "Reader", note: "New articles from the sites you follow" },
  { id: "health", label: "Health", note: "Your daily totals" },
  { id: "calendar", label: "Calendar", note: "Coming events, when Google Calendar is connected" },
  { id: "mail", label: "Inbox", note: "Sender and subject of unread email, when Gmail is connected" },
  { id: "web", label: "The web", note: "Looks things up and shows its sources" },
] as const;
export type YouDoRead = (typeof YOUDO_READS)[number]["id"];

export type YouDoSchedule = { repeat: YouDoRepeat; weekday: YouDoDay | null; month_day: number | null; time: string };
export type YouDoTrigger = "schedule" | "email";
export type YouDoDeliver = "chat" | "note";

export type YouDoInput = {
  title: string;
  instruction: string;
  trigger: YouDoTrigger;
  repeat: YouDoRepeat;
  weekday: YouDoDay | null;
  month_day: number | null;
  /** "HH:MM" on the person's own clock (time_zone). */
  time: string;
  /** For an email trigger: words to look for in new email (sender, subject or text), as in Gmail's search box. */
  mail_match: string;
  reads: YouDoRead[];
  deliver: YouDoDeliver;
};

export type YouDo = YouDoInput & {
  id: string;
  enabled: boolean;
  time_zone: string;
  /** The chat its results go to, once there is one. */
  chat_id: string | null;
  next_run_at: string | null;
  /** Why it stopped by itself, in words for the person; empty otherwise. */
  problem: string;
  last_run: YouDoRun | null;
};

export type YouDoRun = {
  id: string;
  status: "running" | "done" | "failed" | "skipped";
  started_at: string;
  finished_at: string | null;
  /** The first words of the result, or what went wrong. */
  summary: string;
  chat_id: string | null;
  note_id: string | null;
};

export type YouDoOverview = {
  items: YouDo[];
  usage: { running: number; max_running: number; runs: number; max_runs: number; resets_at: string };
  /** Whether Gmail is connected, which an email trigger needs. */
  mail: boolean;
};

export const EMPTY_YOUDO: YouDoInput = { title: "", instruction: "", trigger: "schedule", repeat: "weekdays", weekday: null, month_day: null, time: "08:00", mail_match: "", reads: ["tasks"], deliver: "chat" };

export const YOUDO_EXAMPLES: { body: string; draft: YouDoInput }[] = [
  {
    body: "What needs you today, from your to-dos and calendar, in half a minute.",
    draft: { ...EMPTY_YOUDO, title: "Morning read", instruction: "Tell me only what needs me today: overdue and due to-dos, today’s events and anything that clashes. Start with the one thing to do first. Keep it under 150 words.", reads: ["tasks", "calendar"] },
  },
  {
    body: "Your week in one read: the busiest day, clashes, what to prepare.",
    draft: { ...EMPTY_YOUDO, title: "Week ahead", instruction: "Give me my week in one read: the busiest day, clashes, deadlines and what I should prepare for, day by day.", repeat: "weekly", weekday: "mon", time: "09:00", reads: ["tasks", "calendar"] },
  },
  {
    body: "What got done, what slipped, and what to start on Monday.",
    draft: { ...EMPTY_YOUDO, title: "Friday wrap-up", instruction: "Look back at my week: what got done, what slipped, and the three things to start with on Monday. Be honest and encouraging.", repeat: "weekly", weekday: "fri", time: "17:00", reads: ["tasks", "journal"] },
  },
  {
    body: "The news on a topic you choose, from the web, with sources.",
    draft: { ...EMPTY_YOUDO, title: "News on my topic", instruction: "Find the most important news of the last 24 hours about renewable energy. Five short points at most, each with why it matters. If nothing important happened, say so in one line.", repeat: "daily", time: "07:30", reads: ["web"] },
  },
  {
    body: "A question to write about, picked from what you wrote this week.",
    draft: { ...EMPTY_YOUDO, title: "Evening question", instruction: "Read my journal of this week and ask me one thoughtful question to write about tonight. Say in one sentence why you picked it.", repeat: "daily", time: "20:30", reads: ["journal"] },
  },
  {
    body: "Prepares a to-do with the sender and subject, ready for you to add.",
    draft: { ...EMPTY_YOUDO, title: "Invoices to To-do", instruction: "Prepare a to-do to pay or check each new invoice, with the sender and what it is for in the title.", trigger: "email", mail_match: "subject:(invoice OR bill OR receipt)", reads: ["mail"] },
  },
];

/* ---------- when it runs ---------- */

/** The date and time it is somewhere, at a moment. */
function wallClock(at: number, timeZone: string): { date: string; time: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export const localDateIn = (timeZone: string, at = Date.now()) => wallClock(at, timeZone).date;

export function validTimeZone(tz: string | null | undefined): string {
  try {
    return tz && new Intl.DateTimeFormat("en-US", { timeZone: tz }) ? tz : "UTC";
  } catch {
    return "UTC";
  }
}

/** The moment it is `date` at `time` in a time zone. A time that a clock change skips becomes the one an hour later. */
export function zonedTime(date: string, time: string, timeZone: string): number {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let at = wanted;
  // The offset at a first guess is right except around a clock change, which the second round settles.
  for (let i = 0; i < 2; i++) {
    const w = wallClock(at, timeZone);
    at += wanted - Date.parse(`${w.date}T${w.time}:00Z`);
  }
  return at;
}

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function onDay(s: YouDoSchedule, date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay();
  if (s.repeat === "daily") return true;
  if (s.repeat === "weekdays") return day >= 1 && day <= 5;
  if (s.repeat === "weekly") return YOUDO_DAYS[day] === (s.weekday ?? "mon");
  // The 31st in a shorter month means its last day.
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return d.getUTCDate() === Math.min(s.month_day ?? 1, last);
}

/** The next moment a schedule comes round, always later than `after`. */
export function nextRun(s: YouDoSchedule, timeZone: string, after = Date.now()): number {
  const from = wallClock(after, timeZone).date;
  for (let i = 0; i <= 63; i++) {
    const date = shift(from, i);
    if (!onDay(s, date)) continue;
    const at = zonedTime(date, s.time, timeZone);
    if (at > after) return at;
  }
  return after + 86_400_000; // unreachable: every rule comes round within two months
}

const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number) as [number, number];
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

/** "Every Monday at 9:00 am", "When an email matches “invoice”". */
export function youDoWhen(y: Pick<YouDoInput, "trigger" | "repeat" | "weekday" | "month_day" | "time" | "mail_match">): string {
  if (y.trigger === "email") return y.mail_match ? `When an email matches “${y.mail_match}”` : "When an email arrives";
  const day =
    y.repeat === "weekly" ? `Every ${DAY_NAMES[y.weekday ?? "mon"]}` : y.repeat === "monthly" ? `On day ${y.month_day ?? 1} of every month` : REPEAT_LABELS[y.repeat];
  return `${day} at ${clock(y.time)}`;
}

export const readsLabel = (reads: readonly YouDoRead[]) => YOUDO_READS.filter((r) => reads.includes(r.id)).map((r) => r.label).join(", ");

/** The first moment of the next calendar month (UTC), when the runs of a month start again. */
export function monthBounds(now = new Date()): { start: string; end: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return { start: new Date(Date.UTC(y, m, 1)).toISOString(), end: new Date(Date.UTC(y, m + 1, 1)).toISOString() };
}

/* ---------- on this device's clock (call these in the browser or the app, not on the server) ---------- */

/** "today, 08:00", "Mon 29 Dec, 09:00": a moment on this device's clock. */
export function momentWords(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  const day = days === 0 ? "today" : days === 1 ? "tomorrow" : days === -1 ? "yesterday" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

export function youDoNext(y: YouDo): string {
  if (!y.enabled) return "Paused";
  if (y.trigger === "email") return "Looks every ten minutes";
  return y.next_run_at ? `Next: ${momentWords(y.next_run_at)}` : "";
}

export const RUN_STATUS_WORDS: Record<YouDoRun["status"], string> = { running: "Running", done: "Done", failed: "Didn’t work", skipped: "Skipped" };
