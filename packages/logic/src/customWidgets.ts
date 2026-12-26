import { addDays, isoDate } from "./dates";

/**
 * Widgets a person puts together themselves: one to three blocks, each showing something of theirs. The rules here are pure and shared
 * by the server (what to read), the web (the board in Workspace) and the phone (the same board, and the home-screen widgets).
 *
 * The server answers with a feed: more rows than a block shows, with plain dates. `drawWidget` turns that into what is on screen at one
 * moment, so a widget moves on by itself when a meeting ends or the day changes, without asking the server again.
 */
export const CUSTOM_WIDGET_LIMITS = { total: 20, blocks: 3, count: 8, title: 40, match: 60, text: 280, buttons: 4, describe: 500, spare: 12 } as const;

export const WIDGET_TINTS = ["green", "blue", "violet", "amber", "clay", "mint", "gold", "sand"] as const;
export type WidgetTint = (typeof WIDGET_TINTS)[number];
export const WIDGET_TINT_LABELS: Record<WidgetTint, string> = { green: "Green", blue: "Blue", violet: "Violet", amber: "Amber", clay: "Clay", mint: "Mint", gold: "Pink", sand: "Slate" };

type Show = { id: string; label: string; heading: string; empty: string };
type SourceDef = { label: string; note: string; tint: WidgetTint; /** Has a number of items and words to look for. */ list: boolean; shows: readonly [Show, ...Show[]] };

/** Everything a block can show. The first `shows` entry is the one a new block starts with. */
export const WIDGET_SOURCES = {
  calendar: {
    label: "Calendar",
    note: "Coming events and meetings",
    tint: "blue",
    list: true,
    shows: [
      { id: "both", label: "Naazhi and Google", heading: "Coming up", empty: "Nothing coming up" },
      { id: "naazhi", label: "Naazhi calendar", heading: "Coming up", empty: "Nothing coming up" },
      { id: "google", label: "Google Calendar", heading: "Google Calendar", empty: "Nothing coming up" },
    ],
  },
  tasks: {
    label: "To-dos",
    note: "Tick them right on the widget",
    tint: "green",
    list: true,
    shows: [
      { id: "today", label: "Due today and overdue", heading: "Today", empty: "All clear today" },
      { id: "overdue", label: "Overdue", heading: "Overdue", empty: "Nothing overdue" },
      { id: "week", label: "Next 7 days", heading: "This week", empty: "Nothing due this week" },
      { id: "open", label: "All open", heading: "To-dos", empty: "No open to-dos" },
    ],
  },
  notes: {
    label: "Notes",
    note: "Your notes, newest first",
    tint: "amber",
    list: true,
    shows: [
      { id: "recent", label: "Changed last", heading: "Notes", empty: "No notes here yet" },
      { id: "pinned", label: "Pinned", heading: "Pinned notes", empty: "No pinned notes" },
    ],
  },
  journal: {
    label: "Journal",
    note: "Entries, your streak, or this day in other years",
    tint: "violet",
    list: true,
    shows: [
      { id: "latest", label: "Latest entries", heading: "Journal", empty: "Nothing written yet" },
      { id: "streak", label: "Writing streak", heading: "Writing streak", empty: "Write today to start one" },
      { id: "onthisday", label: "On this day", heading: "On this day", empty: "Nothing from other years" },
    ],
  },
  chats: {
    label: "Chats",
    note: "Pick up a conversation",
    tint: "mint",
    list: true,
    shows: [
      { id: "recent", label: "Latest", heading: "Chats", empty: "No chats yet" },
      { id: "pinned", label: "Pinned", heading: "Pinned chats", empty: "No pinned chats" },
    ],
  },
  health: {
    label: "Health",
    note: "Today’s totals",
    tint: "mint",
    list: false,
    shows: [
      { id: "all", label: "Everything", heading: "Health today", empty: "Open Health in the app to sync" },
      { id: "steps", label: "Steps", heading: "Steps", empty: "Open Health in the app to sync" },
      { id: "sleep", label: "Sleep", heading: "Sleep", empty: "Open Health in the app to sync" },
      { id: "distance", label: "Distance", heading: "Distance", empty: "Open Health in the app to sync" },
      { id: "energy", label: "Active energy", heading: "Active energy", empty: "Open Health in the app to sync" },
    ],
  },
  news: {
    label: "Reader",
    note: "Articles from the sites you follow",
    tint: "clay",
    list: true,
    shows: [
      { id: "unread", label: "Unread", heading: "Reader", empty: "You’re all caught up" },
      { id: "starred", label: "Starred", heading: "Starred articles", empty: "No starred articles" },
    ],
  },
  mail: {
    label: "Gmail",
    note: "Sender and subject",
    tint: "clay",
    list: true,
    shows: [
      { id: "unread", label: "Unread", heading: "Unread email", empty: "No unread email" },
      { id: "inbox", label: "Inbox", heading: "Inbox", empty: "Inbox is empty" },
    ],
  },
  zoho: {
    label: "Zoho",
    note: "From the Zoho apps you connected",
    tint: "gold",
    list: true,
    shows: [
      { id: "mail:unread", label: "Mail: unread", heading: "Zoho Mail", empty: "No unread email" },
      { id: "calendar:upcoming", label: "Calendar", heading: "Zoho Calendar", empty: "Nothing coming up" },
      { id: "crm:deals", label: "CRM: deals", heading: "Zoho CRM deals", empty: "No deals" },
      { id: "crm:leads", label: "CRM: leads", heading: "Zoho CRM leads", empty: "No leads" },
      { id: "books:invoices", label: "Books: invoices", heading: "Zoho Books invoices", empty: "No invoices" },
      { id: "books:bills", label: "Books: bills", heading: "Zoho Books bills", empty: "No bills" },
      { id: "projects:tasks", label: "Projects: tasks", heading: "Zoho Projects", empty: "No tasks" },
      { id: "desk:tickets", label: "Desk: tickets", heading: "Zoho Desk", empty: "No tickets" },
    ],
  },
  countdown: { label: "Countdown", note: "Days until a date", tint: "gold", list: false, shows: [{ id: "days", label: "Days", heading: "Countdown", empty: "Pick a date" }] },
  text: { label: "Your own words", note: "A quote, a goal, a reminder to yourself", tint: "sand", list: false, shows: [{ id: "text", label: "Text", heading: "", empty: "" }] },
  buttons: { label: "Buttons", note: "Open a new note, to-do, entry or chat", tint: "green", list: false, shows: [{ id: "open", label: "Buttons", heading: "", empty: "" }] },
} as const satisfies Record<string, SourceDef>;
export type WidgetSource = keyof typeof WIDGET_SOURCES;
export const WIDGET_SOURCE_IDS = Object.keys(WIDGET_SOURCES) as WidgetSource[];
export const sourceDef = (s: WidgetSource): SourceDef => WIDGET_SOURCES[s];
const showDef = (b: Pick<WidgetBlock, "source" | "show">): Show => sourceDef(b.source).shows.find((s) => s.id === b.show) ?? sourceDef(b.source).shows[0];

/** What a widget button opens, on the phone and on the web. */
export const WIDGET_BUTTONS = {
  entry: { label: "Journal", app: "/journal?new=1", web: "/dashboard/journal" },
  note: { label: "Note", app: "/note/new", web: "/dashboard/notes?new=1" },
  task: { label: "To-do", app: "/task/new", web: "/dashboard/todo" },
  chat: { label: "Ask", app: "/chat", web: "/dashboard/chat" },
} as const;
export type WidgetButton = keyof typeof WIDGET_BUTTONS;
export const WIDGET_BUTTON_IDS = Object.keys(WIDGET_BUTTONS) as WidgetButton[];

export type WidgetBlock = {
  source: WidgetSource;
  /** One of the source's `shows`. */
  show: string;
  count: number;
  /** Only items with these words; empty for all. */
  match: string;
  /** The words of a text block, or what a countdown counts down to. */
  text: string;
  /** The day a countdown ends (YYYY-MM-DD). */
  date: string | null;
  buttons: WidgetButton[];
};
export type CustomWidgetInput = { title: string; tint: WidgetTint; /** The second, smaller line of each item. */ details: boolean; blocks: WidgetBlock[] };
export type CustomWidget = CustomWidgetInput & { id: string };

export const newBlock = (source: WidgetSource, change: Partial<WidgetBlock> = {}): WidgetBlock => ({
  source,
  show: sourceDef(source).shows[0].id,
  count: 3,
  match: "",
  text: "",
  date: null,
  buttons: source === "buttons" ? ["entry", "note", "task"] : [],
  ...change,
});

export const EMPTY_WIDGET: CustomWidgetInput = { title: "My widget", tint: "green", details: true, blocks: [newBlock("tasks")] };

export const WIDGET_EXAMPLES: { body: string; draft: CustomWidgetInput }[] = [
  { body: "Your next two meetings, from Naazhi and Google Calendar.", draft: { title: "Next meetings", tint: "blue", details: true, blocks: [newBlock("calendar", { count: 2 })] } },
  { body: "What is next in the calendar, and what is due.", draft: { title: "My day", tint: "green", details: true, blocks: [newBlock("calendar", { count: 1 }), newBlock("tasks", { count: 4 })] } },
  { body: "Your streak, and what you wrote on this day before.", draft: { title: "Journal", tint: "violet", details: true, blocks: [newBlock("journal", { show: "streak" }), newBlock("journal", { show: "onthisday", count: 1 })] } },
  { body: "The notes you pinned, one tap away.", draft: { title: "Pinned", tint: "amber", details: false, blocks: [newBlock("notes", { show: "pinned", count: 4 })] } },
  { body: "Start a chat, an entry, a note or a to-do.", draft: { title: "Start", tint: "green", details: true, blocks: [newBlock("buttons", { buttons: ["chat", "entry", "note", "task"] })] } },
  { body: "Steps, sleep and the last thing you wrote.", draft: { title: "Wellbeing", tint: "mint", details: true, blocks: [newBlock("health"), newBlock("journal", { count: 1 })] } },
];

/** "Next 2 events", "4 to-dos due today and overdue": one block in words. */
export function blockSays(b: WidgetBlock): string {
  const show = showDef(b);
  const words = b.match ? ` with “${b.match}”` : "";
  if (b.source === "calendar") return `Next ${b.count === 1 ? "event" : `${b.count} events`}, ${show.label}${words}`;
  if (b.source === "text") return "Your own words";
  if (b.source === "countdown") return `Countdown${b.text ? ` to ${b.text}` : ""}`;
  if (b.source === "buttons") return `Buttons: ${b.buttons.map((x) => WIDGET_BUTTONS[x].label).join(", ")}`;
  if (b.source === "health") return `Health: ${show.label.toLowerCase()}`;
  if (b.source === "journal" && b.show === "streak") return "Writing streak";
  return `${sourceDef(b.source).label}: ${show.label.toLowerCase()}, up to ${b.count}${words}`;
}
export const widgetSays = (w: Pick<CustomWidgetInput, "blocks">) => w.blocks.map(blockSays).join(" · ");

/* ---------- what the server answers ---------- */

/** One thing in a feed. Dates are plain, so the device can word them on its own clock. */
export type WidgetRow = {
  id: string;
  title: string;
  /** Ready words for the second line; the device adds the day and time itself. */
  detail: string;
  /** An event: a moment, or a day (YYYY-MM-DD) when it lasts all day. */
  start?: string;
  end?: string;
  all_day?: boolean;
  /** The day a to-do is due, or the only day the row is about (health). */
  day?: string | null;
  /** "HH:MM" of a to-do. */
  time?: string | null;
  /** Where a tap goes, inside the phone app and on the web. `web` is a full address for something in another service. */
  app: string;
  web: string;
};
export type WidgetFeedBlock = WidgetBlock & { rows: WidgetRow[]; /** Why nothing could be read, in words for the person. */ problem: string };
export type WidgetFeed = Omit<CustomWidget, "blocks"> & { blocks: WidgetFeedBlock[] };

/* ---------- what is on screen at one moment ---------- */

export type WidgetLine = { id: string; title: string; detail: string; late: boolean; /** Set for a to-do, which can be ticked. */ task: string | null; big: boolean; /** The second line is its time, which it makes no sense without. */ timed: boolean; /** How many lines of text it may take: more than one for prose when there is room. */ wrap: number; app: string; web: string };
export type WidgetFaceBlock = { heading: string; lines: WidgetLine[]; empty: string; buttons: { label: string; app: string; web: string }[] };
export type WidgetFace = { id: string; title: string; tint: WidgetTint; blocks: WidgetFaceBlock[] };
type Words = { /** A moment's time the way the person set it (12 or 24 hour). */ time: (d: Date) => string };

const DAY_MS = 86_400_000;
/** Your own words and journal entries may run over several lines; a widget gives them the room it has left. */
const PROSE = 8;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const noon = (iso: string) => new Date(`${iso}T12:00:00`);

function dayWords(iso: string, today: string): string {
  const n = dayNumber(iso) - dayNumber(today);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return noon(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** When an event is over. An all-day one ends with its last day on this device's calendar. */
const endOf = (r: WidgetRow) => (r.all_day ? new Date(`${addDays(r.end ?? r.start ?? "", 1)}T00:00:00`).getTime() : Date.parse(r.end ?? r.start ?? ""));

function lineOf(b: WidgetFeedBlock, r: WidgetRow, now: Date, today: string, words: Words): WidgetLine {
  const base = { id: r.id, title: r.title, detail: r.detail, late: false, task: null, big: false, timed: false, wrap: b.source === "journal" ? PROSE : 1, app: r.app, web: r.web };
  if (b.source === "calendar" && r.start) {
    const start = r.all_day ? r.start : isoDate(new Date(r.start));
    const on = r.all_day ? start < today : Date.parse(r.start) <= now.getTime();
    const when = on ? (r.all_day ? "Today, all day" : `Now, until ${words.time(new Date(r.end ?? r.start))}`) : `${dayWords(start, today)}, ${r.all_day ? "all day" : words.time(new Date(r.start))}`;
    return { ...base, timed: true, detail: [when, r.detail].filter(Boolean).join(" · ") };
  }
  if (b.source === "tasks") {
    const late = !!r.day && r.day < today;
    const time = r.time ? words.time(new Date(`${r.day ?? today}T${r.time}:00`)) : "";
    return { ...base, late, task: r.id, detail: r.day ? [dayWords(r.day, today), time].filter(Boolean).join(", ") : "" };
  }
  if (b.source === "health" || (b.source === "journal" && b.show === "streak")) return { ...base, big: true };
  if (r.day) return { ...base, detail: [dayWords(r.day, today), r.detail].filter(Boolean).join(" · ") };
  return base;
}

function visible(b: WidgetFeedBlock, r: WidgetRow, now: Date, today: string): boolean {
  if (b.source === "calendar") return !r.start || endOf(r) > now.getTime();
  if (b.source === "tasks") {
    if (b.show === "today") return !!r.day && r.day <= today;
    if (b.show === "overdue") return !!r.day && r.day < today;
    if (b.show === "week") return !!r.day && r.day <= addDays(today, 6);
  }
  return b.source !== "health" || r.day === today;
}

/** One widget as it looks at a moment, on this device's clock. `hidden` holds to-dos that were just ticked. */
export function drawWidget(feed: WidgetFeed, now: Date, words: Words, hidden: readonly string[] = []): WidgetFace {
  const today = isoDate(now);
  const blocks = feed.blocks.map((b): WidgetFaceBlock => {
    const def = showDef(b);
    const plain = { heading: def.heading, empty: b.problem || def.empty, buttons: [] };
    const own = (title: string, detail: string, big: boolean): WidgetLine => ({ id: b.source, title, detail, late: false, task: null, big, timed: false, wrap: b.source === "text" ? PROSE : 1, app: "/workspace", web: "/dashboard/workspace" });
    if (b.source === "text") return { ...plain, lines: b.text ? [own(b.text, "", false)] : [] };
    if (b.source === "countdown") {
      if (!b.date) return { ...plain, lines: [] };
      const n = dayNumber(b.date) - dayNumber(today);
      const title = n === 0 ? "Today" : `${Math.abs(n)} ${Math.abs(n) === 1 ? "day" : "days"}`;
      return { ...plain, heading: b.text || def.heading, lines: [own(title, n < 0 ? "ago" : n === 0 ? "" : noon(b.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }), true)] };
    }
    if (b.source === "buttons") return { ...plain, lines: [], buttons: b.buttons.map((id) => WIDGET_BUTTONS[id]) };
    const lines = b.rows
      .filter((r) => !hidden.includes(r.id) && visible(b, r, now, today))
      .slice(0, sourceDef(b.source).list ? b.count : undefined)
      .map((r) => lineOf(b, r, now, today, words))
      .map((l) => (feed.details || l.big ? l : { ...l, detail: "" }));
    return { ...plain, lines };
  });
  return { id: feed.id, title: feed.title, tint: feed.tint, blocks };
}

/* ---------- sizes ---------- */

/**
 * The three sizes a widget comes in, in points: what the smaller phones give it. `room` is the height left inside its edges. A bigger
 * phone, or an Android widget dragged larger, passes its own room.
 */
export const WIDGET_SIZES = {
  small: { label: "Small", width: 155, height: 155, room: 120 },
  medium: { label: "Medium", width: 329, height: 155, room: 120 },
  large: { label: "Large", width: 329, height: 326, room: 292 },
} as const;
export type WidgetSizeName = keyof typeof WIDGET_SIZES;

/** The height of each part of a widget, as every drawing of one lays them out (one line of text each; `gap` stands before every part). */
export const WIDGET_PARTS = { title: 22, heading: 16, line: 20, detail: 16, big: 34, buttons: 36, gap: 6 } as const;

/** A block is named when there are several, or when it shows only a figure ("8 h" of what?). */
export const showsHeading = (face: { blocks: readonly WidgetFaceBlock[] }, b: WidgetFaceBlock) => b.heading !== "" && (face.blocks.length > 1 || b.lines.some((l) => l.big));

function heightOf(blocks: readonly WidgetFaceBlock[]): number {
  const P = WIDGET_PARTS;
  const line = (l: WidgetLine) => P.gap + (l.big ? P.big : P.line) + (l.detail ? P.detail : 0);
  return blocks.reduce<number>(
    (sum, b) => sum + (showsHeading({ blocks }, b) ? P.gap + P.heading : 0) + (b.buttons.length ? P.gap + P.buttons : b.lines.length ? b.lines.reduce((n, l) => n + line(l), 0) : b.empty ? P.gap + P.line : 0),
    P.title,
  );
}

const rowsIn = (bs: readonly WidgetFaceBlock[]) => bs.reduce((n, b) => n + b.lines.length, 0);

/** These blocks with rows taken from the longest until they fit; null when even one row each is too much. */
function trimmed(blocks: readonly WidgetFaceBlock[], room: number): WidgetFaceBlock[] | null {
  let left = [...blocks];
  while (heightOf(left) > room) {
    const longest = left.reduce<number>((best, b, i) => (b.lines.length > left[best]!.lines.length ? i : best), 0);
    if (left[longest]!.lines.length < 2) return null;
    left = left.map((b, i) => (i === longest ? { ...b, lines: b.lines.slice(0, -1) } : b));
  }
  return left;
}

/**
 * The part of a widget that fits a height, so nothing is ever cut through the middle of a line. First the small second lines go (never
 * an event's time, nor what a figure means), then the headings of lists when that leaves room for more rows, then rows from the longest
 * block, and whole blocks from the end only when there is no other way. `more` says how many rows are left out.
 * A `narrow` widget (the small square) has room for one button, and on an iPhone it can open only one place.
 */
export function fitWidget(face: WidgetFace, room: number, narrow = false): WidgetFace & { more: number } {
  let blocks = narrow ? face.blocks.map((b) => ({ ...b, buttons: b.buttons.slice(0, 1) })) : face.blocks;
  if (heightOf(blocks) > room) {
    blocks = blocks.map((b) => ({ ...b, lines: b.lines.map((l) => (l.big || l.timed ? l : { ...l, detail: "" })) }));
    const plain = blocks.map((b) => (b.lines.some((l) => l.big) ? b : { ...b, heading: "" }));
    for (let n = blocks.length; n > 0; n--) {
      const named = trimmed(blocks.slice(0, n), room);
      const bare = trimmed(plain.slice(0, n), room);
      const best = named && bare ? (rowsIn(bare) > rowsIn(named) ? bare : named) : (named ?? bare);
      if (best || n === 1) {
        blocks = best ?? blocks.slice(0, 1);
        break;
      }
    }
  }
  // What is left over goes to prose, a line each in turn.
  const prose = blocks.flatMap((b) => b.lines.filter((l) => l.wrap > 1));
  const spare = Math.max(0, Math.floor((room - heightOf(blocks)) / WIDGET_PARTS.line));
  const wrap = (l: WidgetLine) => (l.wrap > 1 ? Math.min(l.wrap, 1 + Math.floor(spare / prose.length) + (prose.indexOf(l) < spare % prose.length ? 1 : 0)) : 1);
  blocks = blocks.map((b) => ({ ...b, lines: b.lines.map((l) => ({ ...l, wrap: wrap(l) })) }));
  return { ...face, blocks, more: rowsIn(face.blocks) - rowsIn(blocks) };
}

/** The smallest wide size that shows all of a widget. */
export const widgetSizeFor = (face: WidgetFace): "medium" | "large" => (heightOf(face.blocks) <= WIDGET_SIZES.medium.room ? "medium" : "large");

/** The coming moments when any of these widgets looks different: an event starts or ends, or a day begins. The first is now. */
export function widgetMoments(feeds: readonly WidgetFeed[], now: Date, max = 10): Date[] {
  const t = now.getTime();
  const midnight = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).getTime();
  const horizon = midnight(2);
  const events = feeds.flatMap((f) => f.blocks.filter((b) => b.source === "calendar").flatMap((b) => b.rows.filter((r) => r.start).flatMap((r) => (r.all_day ? [] : [Date.parse(r.start!), endOf(r)]))));
  const later = [...new Set([midnight(1), midnight(2), ...events])].filter((x) => x > t && x <= horizon).sort((a, b) => a - b);
  return [now, ...later.slice(0, max - 1).map((x) => new Date(x))];
}

/* ---------- a sentence, read without an AI ---------- */

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"];
/** The words that point at each source, in the order they are tried. */
const HINTS: [WidgetSource, RegExp][] = [
  ["zoho", /\bzoho\b/],
  ["mail", /\b(e-?mails?|gmail|inbox)\b/],
  ["calendar", /\b(meetings?|events?|calend[ae]r|appointments?|agenda|calls)\b/],
  ["tasks", /\b(to-?dos?|tasks?|chores?|deadlines?|overdue)\b/],
  ["notes", /\bnotes?\b/],
  ["journal", /\b(journals?|jounals?|diary|streak|entries|on this day)\b/],
  ["chats", /\b(chats?|conversations?)\b/],
  ["health", /\b(health|steps?|sleep|calories|distance walked)\b/],
  ["news", /\b(news|articles?|reader|rss|feeds?)\b/],
  ["buttons", /\b(buttons?|shortcuts?)\b/],
];

/**
 * The widget a sentence asks for, by its plain words: what the server falls back on when the AI is off, busy or used up. Null when no
 * word says what to show.
 */
export function guessWidget(sentence: string): CustomWidgetInput | null {
  const s = ` ${sentence.toLowerCase()} `;
  const found = HINTS.map(([source, re]) => ({ source, at: s.search(re) })).filter((f) => f.at >= 0);
  const picked = found
    // "Zoho mail" is one thing, and "chat" alone usually says where the person is, not what to show.
    .filter((f) => !(found.some((x) => x.source === "zoho") && (f.source === "mail" || f.source === "calendar")))
    .sort((a, b) => a.at - b.at)
    .slice(0, CUSTOM_WIDGET_LIMITS.blocks);
  if (!picked.length) return null;
  const blocks = picked.map(({ source, at }, i) => {
    // The number belongs to the thing it stands before: "next 2 meetings and 3 to-dos".
    const before = s.slice(i ? picked[i - 1]!.at : 0, at);
    const word = [...before.matchAll(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight)\b/g)].pop()?.[1];
    const n = word ? (Number(word) || NUMBERS.indexOf(word)) : /\bnext (meeting|event|appointment)\b/.test(s) && source === "calendar" ? 1 : 3;
    const count = Math.min(Math.max(n, 1), CUSTOM_WIDGET_LIMITS.count);
    const show =
      source === "calendar"
        ? /\bgoogle\b/.test(s) && !/\b(naazhi|our|both|my own)\b/.test(s) ? "google" : "both"
        : source === "tasks"
          ? /\boverdue\b/.test(s) && !/\btoday\b/.test(s) ? "overdue" : /\bweek\b/.test(s) ? "week" : /\b(all|open)\b/.test(s) ? "open" : "today"
          : source === "journal"
            ? /\bstreak\b/.test(s) ? "streak" : /\bon this day\b/.test(s) ? "onthisday" : "latest"
            : source === "notes" || source === "chats"
              ? /\bpinned\b/.test(s) ? "pinned" : "recent"
              : source === "health"
                ? /\bsteps?\b/.test(s) ? "steps" : /\bsleep\b/.test(s) ? "sleep" : "all"
                : source === "zoho"
                  ? /\bdeals?\b/.test(s) ? "crm:deals" : /\bleads?\b|\bcrm\b/.test(s) ? "crm:leads" : /\binvoices?\b|\bbooks\b/.test(s) ? "books:invoices" : /\bcalend[ae]r|meetings?|events?\b/.test(s) ? "calendar:upcoming" : /\btickets?\b|\bdesk\b/.test(s) ? "desk:tickets" : /\bprojects?\b/.test(s) ? "projects:tasks" : "mail:unread"
                  : undefined;
    return newBlock(source, { count, ...(show ? { show } : {}) });
  });
  const first = blocks[0]!;
  const title = blocks.length > 1 ? "My day" : first.source === "calendar" ? (first.count === 1 ? "Next meeting" : "Next meetings") : showDef(first).heading || sourceDef(first.source).label;
  return { title, tint: sourceDef(first.source).tint, details: true, blocks };
}
