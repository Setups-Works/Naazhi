import type { CalendarEvent } from "@untitled/types";

import { addDays, isoDate } from "./dates";

/** A calendar event as its form holds it: local days and times. The web dialog and the app's screen share these rules. */
export const EVENT_TONES = ["blue", "violet", "green", "amber", "clay", "mint", "gold", "sand"] as const;
export type EventTone = (typeof EVENT_TONES)[number];
export type EventDraft = {
  title: string;
  description: string;
  location: string;
  start_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_date: string; // YYYY-MM-DD
  end_time: string; // HH:mm
  all_day: boolean;
  color: EventTone | string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime();

/** Unknown or legacy colours fall back to blue so an event is never left unstyled. */
export const eventTone = (color: string): EventTone => ((EVENT_TONES as readonly string[]).includes(color) ? (color as EventTone) : "blue");

/** Every 15 minutes of the day, for the time pickers. */
export const EVENT_TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);

/** Form values → the stored row. All-day events run from the start of the first day to the end of the last. */
export function draftToRow(d: EventDraft) {
  const start = d.all_day ? new Date(`${d.start_date}T00:00:00`) : new Date(`${d.start_date}T${d.start_time || "09:00"}:00`);
  const end = d.all_day ? new Date(`${d.end_date}T23:59:59`) : new Date(`${d.end_date}T${d.end_time || "10:00"}:00`);
  return {
    title: d.title.trim(),
    description: d.description.trim(),
    location: d.location.trim(),
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    all_day: d.all_day,
    color: d.color,
  };
}

/** A stored event → form values. */
export function eventToDraft(ev: Omit<CalendarEvent, "id">): EventDraft {
  const s = new Date(ev.start_at);
  const e = new Date(ev.end_at);
  return {
    title: ev.title,
    description: ev.description,
    location: ev.location,
    start_date: isoDate(s),
    start_time: clock(s),
    end_date: isoDate(e),
    end_time: clock(e),
    all_day: ev.all_day,
    color: eventTone(ev.color),
  };
}

/** A blank form for a new event starting at `time` on `date`, lasting an hour. */
export function newDraft(date: string, time = "09:00"): EventDraft {
  const [h = 9, m = 0] = time.split(":").map(Number);
  return {
    title: "",
    description: "",
    location: "",
    start_date: date,
    start_time: time,
    end_date: h + 1 > 23 ? addDays(date, 1) : date,
    end_time: `${pad((h + 1) % 24)}:${pad(m)}`,
    all_day: false,
    color: "blue",
  };
}

/** Moving the start moves the end with it, so a timed event keeps its length; an all-day event keeps its last day if it still can. */
export function moveEventStart(d: EventDraft, date: string, time: string): EventDraft {
  if (d.all_day) return { ...d, start_date: date, end_date: d.end_date < date ? date : d.end_date };
  const length = Math.max(at(d.end_date, d.end_time) - at(d.start_date, d.start_time), 0);
  const end = new Date(at(date, time) + length);
  return { ...d, start_date: date, start_time: time, end_date: isoDate(end), end_time: clock(end) };
}

/** What stops this event from being saved, in words, or an empty string. */
export function eventDraftError(d: EventDraft): string {
  if (!d.title.trim()) return "Give the event a title.";
  if (!d.all_day && at(d.end_date, d.end_time) <= at(d.start_date, d.start_time)) return "The event has to end after it starts.";
  if (d.all_day && d.end_date < d.start_date) return "The last day can’t be before the first.";
  return "";
}
