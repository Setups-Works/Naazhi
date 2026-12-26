/** Android notification channels: messages from admins and people (loud), and the app's own reminders (quiet). */
export const CHANNEL = { messages: "messages", reminders: "reminders", alerts: "alerts" } as const;

/** The kind of notification that carries the Done and Snooze buttons. */
export const CATEGORY = { task: "task" } as const;

/** Reminders are planned this many days ahead and replanned whenever the app opens. */
export const PLAN_DAYS = 7;

/** iOS keeps at most 64 pending notifications; stay well under. */
export const MAX_SCHEDULED = 60;

/** Fewest milliseconds between two replanning runs from foreground changes. */
export const REPLAN_MIN_MS = 10 * 60 * 1000;
