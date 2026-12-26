import { addDays } from "./dates";
import { healthOverview, type HealthOverview } from "./health";
import type { WidgetFace, WidgetLine, WidgetTint } from "./customWidgets";

/**
 * The "What's new" card on Home, the same on the web, in the Mac and Windows apps and in the phone app. Change `id` with every new set:
 * a card somebody closed stays closed until then. Each slide has a moving picture ("scene") that every platform draws from its own parts.
 */
export type WhatsNewScene = "widgets" | "apps" | "health" | "youdo" | "thinking" | "subchat";
export type WhatsNewSlide = { scene: WhatsNewScene; title: string; body: string; action: string; /** Where the button goes. */ web: string; app: string };

export const WHATS_NEW: { id: string; slides: readonly WhatsNewSlide[] } = {
  id: "2026-12-26",
  slides: [
    { scene: "widgets", title: "Widgets you make with a sentence", body: "Say “my next 2 meetings” and see it in Workspace and on your phone’s home screen. Tick a to-do or move it to tomorrow right there.", action: "Make a widget", web: "/dashboard/workspace", app: "/workspace?view=workspace" },
    { scene: "apps", title: "Google and Zoho, next to the message box", body: "The plug button lists every tool. Tick the ones to use in a message, or add a new one without leaving chat.", action: "Open chat", web: "/dashboard/chat", app: "/chat" },
    { scene: "youdo", title: "YouDo works while you don’t", body: "Ask once, like “every morning, tell me what’s on today”. YouDo runs it on time, or when a matching email arrives.", action: "Set up YouDo", web: "/dashboard/settings/youdo", app: "/profile?section=youdo" },
    { scene: "health", title: "Health, redrawn", body: "Steps and sleep as two rings, your week at a glance, and how each figure compares with your usual day.", action: "Open Health", web: "/dashboard/health", app: "/health" },
    { scene: "thinking", title: "Answers that think first", body: "Pick Think longer or Research, search the web, and check the sources behind the answer.", action: "Ask something", web: "/dashboard/chat", app: "/chat" },
    { scene: "subchat", title: "Side questions in a sub chat", body: "Branch off from any answer to dig into one point. Your main chat stays as it was.", action: "Open chat", web: "/dashboard/chat", app: "/chat" },
  ],
};

/* ---------- sample content of the pictures: made up, and the same everywhere ---------- */

const line = (id: string, title: string, detail = "", more: Partial<WidgetLine> = {}): WidgetLine => ({ id, title, detail, late: false, task: null, big: false, timed: false, wrap: 1, app: "/workspace", web: "/dashboard/workspace", ...more });
const todo = (id: string, title: string, detail = "") => line(id, title, detail, { task: id });
const face = (id: string, title: string, tint: WidgetTint, blocks: [heading: string, lines: WidgetLine[]][]): WidgetFace => ({ id, title, tint, blocks: blocks.map(([heading, lines]) => ({ heading, lines, empty: "", buttons: [] })) });

const MEETINGS = [line("m1", "Design review", "Today, 11:00 am · Room 2", { timed: true }), line("m2", "Lunch with Sam", "Today, 1:00 pm · Cafe Blue", { timed: true })];
const TODOS = [todo("t1", "Send the pricing page"), todo("t2", "Pay the electricity bill"), todo("t3", "Call the bank")];

/** Sentences and the widgets they make. */
export const SAMPLE_WIDGETS: readonly { ask: string; face: WidgetFace }[] = [
  { ask: "My next 2 meetings", face: face("meetings", "Next meetings", "blue", [["Coming up", MEETINGS]]) },
  { ask: "What’s due today", face: face("today", "Today", "green", [["Today", TODOS]]) },
  { ask: "My day: meetings and to-dos", face: face("day", "My day", "violet", [["Coming up", MEETINGS], ["Today", TODOS]]) },
  { ask: "My journal streak", face: face("streak", "Journal", "amber", [["Writing streak", [line("s", "12 days", "Longest so far", { big: true })]]]) },
];

const HEALTH_DAY = "2026-10-21";
const WEEK = [[8420, 451], [6100, 402], [10350, 468], [7240, 395], [9130, 440], [4980, 505], [7860, 432]] as const;
/** A made-up day, through the same function the Health page uses. */
export const SAMPLE_HEALTH: HealthOverview = healthOverview(
  WEEK.map(([steps, sleep], i) => ({ day: addDays(HEALTH_DAY, -i), steps, sleep_minutes: sleep, distance_m: Math.round(steps * 0.72), active_kcal: Math.round(steps * 0.045), resting_hr: 58 + (i % 3), hr_min: 52, hr_max: 131 + i, source: "healthkit" as const, synced_at: "" })),
  HEALTH_DAY,
  HEALTH_DAY,
);

export const SAMPLE_YOUDO = [
  { title: "Morning brief", when: "Every day, 8:00 am", result: "2 meetings and 3 to-dos today" },
  { title: "Week in review", when: "Every Friday, 6:00 pm", result: "11 to-dos done, 5 journal entries" },
  { title: "Invoice watch", when: "When an email mentions “invoice”", result: "Invoice due Friday" },
] as const;

export const SAMPLE_CHAT = {
  question: "How do I prepare for a 10K in eight weeks?",
  thinking: "Thinking it through…",
  answer: "Run three times a week and make only one of them hard. Add about 10% each week, and rest more in the last one.",
  branch: "What should I eat the night before?",
  branchAnswer: "Something plain you know well, like rice or pasta.",
} as const;
