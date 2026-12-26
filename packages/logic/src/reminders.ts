import { clockLabel, remindAt } from "./tasks";
import { EVENING_TIME, inQuietHours, leadWords, WEEKLY_TIME, type ReminderSettings } from "./reminderSettings";
import { journalStreak } from "./widgets";

/**
 * Plans the phone's own reminders (to-dos, journal, events) from the person's data. Pure: the app hands in what it has read and
 * schedules whatever comes back, so the wording and timing are decided (and tested) here and the app only delivers them.
 */

export type ReminderKind = "tasks" | "journal" | "event";
/** `urgent` marks a reminder for a set time (shown prominently); the morning summary and journal nudge are quiet. */
export type Reminder = { /** Stays the same each time the plan is made again, so a reminder is never shown twice. */ id: string; kind: ReminderKind; at: number; title: string; body: string; url: string; urgent?: boolean; /** The to-do a timed reminder is about, so it can be finished or snoozed from the reminder. */ taskId?: string };

type PlanTask = {
  id?: string;
  parent_id?: string | null;
  title: string;
  due_date: string | null;
  start_date?: string | null;
  /** Time of day to be reminded on the due date ("HH:MM"). */
  remind_time?: string | null;
  done: boolean;
  cancelled: boolean;
  archived: boolean;
};
type PlanEvent = { id: string; title: string; start_at: string; all_day: boolean };

export type ReminderInput = {
  now: number;
  tasks: PlanTask[];
  entryDates: string[];
  events: PlanEvent[];
  on: { tasks: boolean; journal: boolean; events: boolean };
  settings: ReminderSettings;
  days: number;
  max: number;
};

/** A calendar day as YYYY-MM-DD in the phone's own time zone. */
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "HH:MM" on the day that starts at `day`. */
const atClock = (day: Date, clock: string) => new Date(day).setHours(Number(clock.slice(0, 2)), Number(clock.slice(3, 5)), 0, 0);

const list = (titles: string[]) => {
  const shown = titles.slice(0, 3).join(", ");
  return titles.length > 3 ? `${shown} and ${titles.length - 3} more` : shown;
};

export function planReminders(i: ReminderInput): Reminder[] {
  const out: Reminder[] = [];
  const todayIso = dayOf(new Date(i.now));
  const open = i.tasks.filter((t) => !t.done && !t.cancelled && !t.archived && t.due_date);
  // Counts and lists speak of to-dos; a sub-task shares its to-do's day and is already covered by it.
  const whole = open.filter((t) => !t.parent_id);
  const s = i.settings;

  const lead = s.leadMinutes * 60_000;
  /** The alert ahead of a set time (when there is still time for it) and the one on the time. */
  const timed = (key: string, kind: ReminderKind, at: number, title: string, url: string, soon: string, due: string, taskId?: string) => {
    if (lead > 0 && at - lead > i.now) out.push({ id: `${key}:early:${at}`, kind, at: at - lead, title, body: soon, url, urgent: true, ...(taskId ? { taskId } : {}) });
    out.push({ id: `${key}:${at}`, kind, at, title, body: due, url, urgent: true, ...(taskId ? { taskId } : {}) });
  };

  // A to-do with its own reminder time is reminded by name, ahead of that time and on it.
  if (i.on.tasks) {
    const horizon = i.now + i.days * 86_400_000;
    for (const t of open) {
      const at = remindAt(t);
      if (at !== null && at > i.now && at <= horizon)
        timed(`task:${t.id ?? t.title}`, "tasks", at, t.title, "/todo", `Due in ${leadWords(s.leadMinutes)}, at ${clockLabel(t.remind_time!)}`, `Due now · ${clockLabel(t.remind_time!)}`, t.id);
    }
  }

  for (let d = 0; d < i.days; d++) {
    const base = new Date(i.now);
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() + d);
    const iso = dayOf(base);

    if (i.on.tasks) {
      const at = atClock(base, s.summaryTime);
      // Everything due that day, plus what is still overdue (it stays on the list until it is done).
      const due = whole.filter((t) => t.due_date! <= iso);
      if (at > i.now && due.length) {
        out.push({
          id: `summary:${iso}`,
          kind: "tasks",
          at,
          title: due.length === 1 ? "1 to-do for today" : `${due.length} to-dos for today`,
          body: list(due.map((t) => t.title)),
          url: "/todo",
        });
      }
      const evening = atClock(base, EVENING_TIME);
      const left = whole.filter((t) => t.due_date === iso);
      if (s.evening && evening > i.now && left.length)
        out.push({ id: `evening:${iso}`, kind: "tasks", at: evening, title: left.length === 1 ? "1 to-do still open today" : `${left.length} to-dos still open today`, body: list(left.map((t) => t.title)), url: "/todo" });
      const weekly = atClock(base, WEEKLY_TIME);
      if (s.weekly && base.getDay() === 0 && weekly > i.now) {
        const end = new Date(base);
        end.setDate(end.getDate() + 7);
        const next = whole.filter((t) => t.due_date! > iso && t.due_date! <= dayOf(end));
        out.push({
          id: `weekly:${iso}`,
          kind: "tasks",
          at: weekly,
          title: "Plan your week",
          body: next.length ? `${next.length === 1 ? "1 to-do is" : `${next.length} to-dos are`} due: ${list(next.map((t) => t.title))}` : "Nothing is due yet. A good moment to decide what matters.",
          url: "/todo",
        });
      }
    }

    if (i.on.journal) {
      const at = atClock(base, s.journalTime);
      const written = i.entryDates.includes(iso);
      if (at > i.now && !written) {
        const streak = d === 0 ? journalStreak(i.entryDates, todayIso) : 0;
        out.push({
          id: `journal:${iso}`,
          kind: "journal",
          at,
          title: "Time to write today’s entry",
          body: streak > 0 ? `Keep your ${streak}-day streak going.` : "Take a minute to write down how today went.",
          url: "/journal?new=1",
        });
      }
    }
  }

  if (i.on.events) {
    const horizon = i.now + i.days * 86_400_000;
    for (const ev of i.events) {
      const start = new Date(ev.start_at).getTime();
      if (Number.isNaN(start) || start <= i.now || start > horizon) continue;
      if (ev.all_day) {
        const at = atClock(new Date(start), s.summaryTime);
        if (at > i.now) out.push({ id: `event:${ev.id}:${at}`, kind: "event", at, title: ev.title, body: "All day today", url: "/workspace" });
      } else {
        timed(`event:${ev.id}`, "event", start, ev.title, "/workspace", `Starts in ${leadWords(s.leadMinutes)}`, "Starting now");
      }
    }
  }

  // Quiet hours hold everything back except a to-do the person gave a time: they asked for exactly that moment.
  return out
    .filter((r) => (r.kind === "tasks" && r.urgent) || !inQuietHours(r.at, s))
    .sort((a, b) => a.at - b.at)
    .slice(0, i.max);
}
