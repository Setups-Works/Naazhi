import { EVENT_TONES, type EventDraft, type EventTone } from "@untitled/logic/eventDraft";
import type { Task } from "../../lib/workspace";

export type CalendarViewMode = "month" | "week" | "day" | "agenda";

export const CALENDAR_VIEWS: { id: CalendarViewMode; label: string }[] = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
  { id: "agenda", label: "Agenda" },
];

export type CalendarTone = EventTone;

export const CALENDAR_TONES = EVENT_TONES;

export type CalendarEventItem = {
  id: string;
  external_id: string | null;
  calendar_id: string;
  title: string;
  description: string;
  location: string;
  start_at: string;
  end_at: string;
  all_day: boolean;
  color: CalendarTone | string;
  created_at: string;
  updated_at: string;
};

export type { EventDraft };

export type CalendarTaskItem = Task;
