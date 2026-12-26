import { addDays, isoDate, toDate } from "./dates";

/** Home's day card, on web and phone: what is on a day, in the order it happens, and which of the coming days have something. */
export type DayEvent = { id: string; title: string; start_at: string; end_at: string; all_day: boolean };
export type DayTask = { id: string; title: string; due_date: string | null; done: boolean; remind_time?: string | null; cancelled?: boolean; archived?: boolean };

/** `at` is the local clock time as HH:MM, or null for a whole day or a to-do without a time. */
export type DayRow<E, T> = { kind: "event"; id: string; at: string | null; over: boolean; event: E } | { kind: "task"; id: string; at: string | null; over: boolean; task: T };

const MAX_SPAN_DAYS = 366;
export const DAYS_SHOWN = 7;

/** The local calendar days an event touches. A timed event ending exactly at midnight does not spill into the next day. */
export function eventDays(ev: Pick<DayEvent, "start_at" | "end_at">): string[] {
  const start = toDate(ev.start_at);
  const end = toDate(ev.end_at);
  const last = isoDate(end.getTime() > start.getTime() ? new Date(end.getTime() - 1) : end);
  const days: string[] = [];
  let iso = isoDate(start);
  while (iso <= last && days.length < MAX_SPAN_DAYS) {
    days.push(iso);
    iso = addDays(iso, 1);
  }
  return days;
}

const clock = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const live = (t: DayTask) => !t.cancelled && !t.archived;

/** One day in the order it happens: whole-day events, then everything with a time, then the other to-dos with finished ones last. */
export function dayRows<E extends DayEvent, T extends DayTask>(events: readonly E[], tasks: readonly T[], day: string, now: Date): DayRow<E, T>[] {
  const rows: DayRow<E, T>[] = [
    ...events
      .filter((e) => eventDays(e).includes(day))
      // An event that began on an earlier day has no start time today.
      .map((event) => ({ kind: "event" as const, id: event.id, at: event.all_day || isoDate(toDate(event.start_at)) !== day ? null : clock(toDate(event.start_at)), over: toDate(event.end_at) <= now, event })),
    ...tasks.filter((t) => live(t) && t.due_date === day).map((task) => ({ kind: "task" as const, id: task.id, at: task.remind_time?.slice(0, 5) || null, over: task.done, task })),
  ];
  const group = (r: DayRow<E, T>) => (r.at ? 1 : r.kind === "event" ? 0 : r.over ? 3 : 2);
  return rows.sort((a, b) => group(a) - group(b) || (a.at ?? "").localeCompare(b.at ?? ""));
}

/** Open to-dos from before today, oldest first. */
export const lateTasks = <T extends DayTask>(tasks: readonly T[], today: string): T[] =>
  tasks.filter((t) => live(t) && !t.done && !!t.due_date && t.due_date < today).sort((a, b) => a.due_date!.localeCompare(b.due_date!));

/** Today and the six days after it, with how much is still open on each. */
export function daysAhead(events: readonly DayEvent[], tasks: readonly DayTask[], today: string): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  const add = (day: string) => counts.set(day, (counts.get(day) ?? 0) + 1);
  for (const e of events) eventDays(e).forEach(add);
  for (const t of tasks) if (live(t) && !t.done && t.due_date) add(t.due_date);
  return Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i)).map((date) => ({ date, count: counts.get(date) ?? 0 }));
}
