import { completeTask } from "@untitled/api-client";
import { SNOOZE_MINUTES } from "@untitled/logic";
import * as Notifications from "expo-notifications";

import { CATEGORY, CHANNEL } from "./constants";
import { api } from "@/lib/api";
import { isoDate } from "@/lib/dates";
import { getRuntimePrefs } from "@/lib/preferences";

export const ACTION = { done: "done", snooze: "snooze" } as const;

/** The buttons on a timed to-do's notification. They open the app: only then is the change sure to reach the server. */
export const registerActions = () =>
  Notifications.setNotificationCategoryAsync(CATEGORY.task, [
    { identifier: ACTION.done, buttonTitle: "Mark done", options: { opensAppToForeground: true } },
    { identifier: ACTION.snooze, buttonTitle: `Snooze ${SNOOZE_MINUTES} min`, options: { opensAppToForeground: true } },
  ]).catch(() => undefined);

/** Runs a button of a to-do's notification. True when it was one; `changed` is called after the to-do was finished. */
export async function runAction(response: Notifications.NotificationResponse, changed: () => void): Promise<boolean> {
  const { content } = response.notification.request;
  const taskId = content.data?.taskId;
  if (typeof taskId !== "string") return false;
  if (response.actionIdentifier === ACTION.done) {
    await completeTask(api, taskId, { done: true, today: isoDate(), archive: getRuntimePrefs().archiveCompleted });
    changed();
    return true;
  }
  if (response.actionIdentifier === ACTION.snooze) {
    await Notifications.scheduleNotificationAsync({
      // `snoozed` keeps it through the next replanning (reminders.ts), as long as the to-do is still open.
      content: { title: content.title ?? "", body: "Reminding you again", data: { url: content.data?.url, taskId, snoozed: true }, sound: "default", categoryIdentifier: CATEGORY.task },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: Date.now() + SNOOZE_MINUTES * 60_000, channelId: CHANNEL.alerts },
    });
    return true;
  }
  return false;
}
