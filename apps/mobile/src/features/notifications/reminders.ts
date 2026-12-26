import { planReminders, type Reminder } from "@untitled/logic";
import type { CalendarEvent, JournalEntry, ListResponse, Task } from "@untitled/types";
import * as Notifications from "expo-notifications";

import { CATEGORY, CHANNEL, MAX_SCHEDULED, PLAN_DAYS } from "./constants";
import type { NotificationPrefs } from "./prefs";
import { dbQuery } from "@/features/chat/db";
import { api } from "@/lib/api";
import { getRuntimePrefs } from "@/lib/preferences";
import { readPages } from "@/lib/readPages";

/** Reads what the reminders are about. A part that can't be read (offline) is left out; the rest are still planned. */
async function load() {
  const [tasks, entries, events] = await Promise.allSettled([
    readPages<Task>("/api/v1/tasks?done=false&archived=false&cancelled=false"),
    api.get<ListResponse<JournalEntry>>("/api/v1/journal?limit=200"),
    dbQuery<CalendarEvent[]>({
      table: "calendar_events",
      op: "select",
      columns: "id,title,start_at,all_day",
      // From yesterday on: without this the oldest 500 events came back and, with a longer history, the coming ones never did.
      filters: [{ column: "start_at", op: "gte", value: new Date(Date.now() - 86_400_000).toISOString() }],
      order: [{ column: "start_at", ascending: true }],
      limit: 500,
    }),
  ]);
  return {
    ok: tasks.status === "fulfilled" && entries.status === "fulfilled",
    // A sub-task carries its to-do's date; the to-do already speaks for it.
    tasks: tasks.status === "fulfilled" ? tasks.value.filter((t) => !t.parent_id || t.remind_time) : [],
    entryDates: entries.status === "fulfilled" ? entries.value.data.map((e) => e.entry_date) : [],
    events: events.status === "fulfilled" ? (events.value ?? []) : [],
  };
}

async function schedule(r: Reminder) {
  await Notifications.scheduleNotificationAsync({
    content: { title: r.title, body: r.body, data: { url: r.taskId ? `/task/${r.taskId}` : r.url, ...(r.taskId ? { taskId: r.taskId } : {}) }, sound: r.urgent ? "default" : undefined, ...(r.taskId ? { categoryIdentifier: CATEGORY.task } : {}) },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: r.urgent ? CHANNEL.alerts : CHANNEL.reminders },
  });
}

/**
 * Replaces the phone's scheduled reminders with a fresh plan from the person's current to-dos, journal and events. The wording is
 * worked out when the app runs (so it names real tasks), and the system delivers them later even if the app is closed; the next time
 * the app opens the plan is made again. Nothing is changed when the data could not be read, so one offline moment never clears them.
 */
export async function replanReminders(prefs: NotificationPrefs): Promise<void> {
  if (!prefs.enabled) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return;
  }
  const data = await load();
  if (!data.ok) return;
  const plan = planReminders({
    now: Date.now(),
    tasks: data.tasks,
    entryDates: data.entryDates,
    events: data.events,
    on: { tasks: prefs.tasks, journal: prefs.journal, events: prefs.events },
    settings: getRuntimePrefs().reminders,
    days: PLAN_DAYS,
    max: MAX_SCHEDULED,
  });
  // Everything planned earlier goes, except a reminder the person snoozed for a to-do that is still open.
  const open = new Set(data.tasks.map((t) => t.id));
  const waiting = await Notifications.getAllScheduledNotificationsAsync();
  const old = waiting.filter((n) => !(n.content.data?.snoozed === true && open.has(String(n.content.data.taskId))));
  await Promise.all(old.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => undefined)));
  for (const r of plan) await schedule(r).catch(() => undefined);
}

export const clearReminders = () => Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
