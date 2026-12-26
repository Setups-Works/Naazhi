import { addDays, isoDate } from "./dates";
import { CUSTOM_WIDGET_LIMITS, drawWidget, fitWidget, newBlock, widgetMoments, type CustomWidget, type WidgetFace, type WidgetFeed, type WidgetLine, type WidgetTint } from "./customWidgets";
import { WIDGET_NAMES } from "./widgets";

/**
 * The home-screen widgets of the phone app. Four are ready made and one ("My widget") shows any widget the person put together; all five
 * are the same kind of thing, so they share one feed from the server, one drawing and one set of sizes on iOS and Android.
 */
export const READY_WIDGETS: CustomWidget[] = [
  { id: WIDGET_NAMES.tasks, title: "Today", tint: "green", details: true, blocks: [newBlock("tasks", { count: CUSTOM_WIDGET_LIMITS.count })] },
  { id: WIDGET_NAMES.quick, title: "Write", tint: "green", details: true, blocks: [newBlock("buttons")] },
  { id: WIDGET_NAMES.health, title: "Health today", tint: "mint", details: true, blocks: [newBlock("health")] },
  { id: WIDGET_NAMES.journal, title: "Journal", tint: "violet", details: true, blocks: [newBlock("journal", { count: 1 }), newBlock("journal", { show: "streak" })] },
];
const isReady = (id: string) => READY_WIDGETS.some((w) => w.id === id);
/** The person's own among a feed for the home screen. */
export const ownWidgets = (feeds: readonly WidgetFeed[]) => feeds.filter((f) => !isReady(f.id));

/** Words of a home-screen widget that has nothing of the person's to show. */
export const HOME_WIDGET_TEXT = {
  signIn: "Open Naazhi to sign in",
  none: "Open Workspace in Naazhi to make your first widget",
  loading: "Open Naazhi to fill this widget",
} as const;

/** The widget one placed on the home screen shows: the chosen one, or the first when nothing was chosen or it was deleted. */
export const pickWidget = (feeds: readonly WidgetFeed[], name: string, chosen: string | null | undefined): WidgetFeed | null =>
  name === WIDGET_NAMES.mine ? (ownWidgets(feeds).find((f) => f.id === chosen) ?? ownWidgets(feeds)[0] ?? null) : (feeds.find((f) => f.id === name) ?? null);

/** Only what a drawing needs: iOS keeps every coming moment of every widget, so each line is small. Nothing here is null, which iOS can't store. */
export type HomeLine = Pick<WidgetLine, "id" | "title" | "detail" | "late" | "big" | "wrap" | "app" | "web"> & { task: string; /** A to-do of today or before: the day it can be put off to (YYYY-MM-DD). */ later: string };
export type HomeFace = { title: string; tint: WidgetTint; /** Beside the title: a streak. */ note: string; /** "1/3" when a tap brings more rows. */ page: string; blocks: { heading: string; empty: string; lines: HomeLine[]; buttons: { label: string; app: string }[] }[] };

/** Enough for every list in full; more taps than this nobody makes. */
const MAX_PAGES = 8;

/**
 * One widget at a moment, as pages cut to the room it has: what doesn't fit on the first is a tap away, without opening the app.
 * `narrow` is the small square. There is always at least one page.
 */
export function homePages(feed: WidgetFeed, now: Date, words: { time: (d: Date) => string }, size: { room: number; narrow: boolean }): HomeFace[] {
  let whole = drawWidget(feed, now, words);
  let note = "";
  if (feed.id === WIDGET_NAMES.journal) {
    // The streak stands beside the title, which leaves the room to what was written.
    note = whole.blocks[1]?.lines[0]?.title ?? "";
    whole = { ...whole, blocks: whole.blocks.slice(0, 1) };
  }
  const faces: WidgetFace[] = [];
  for (let left = whole; faces.length < MAX_PAGES && (!faces.length || left.blocks.length); ) {
    const face = fitWidget(left, size.room, size.narrow);
    faces.push(face);
    // Rows are only ever taken off the end of a block, and blocks off the end of the widget.
    left = { ...left, blocks: left.blocks.flatMap((b, i) => (i >= face.blocks.length ? [b] : b.lines.length > face.blocks[i]!.lines.length ? [{ ...b, lines: b.lines.slice(face.blocks[i]!.lines.length) }] : [])) };
  }
  const named = whole.blocks.length > 1;
  const today = isoDate(now);
  const due = new Map(feed.blocks.flatMap((b) => (b.source === "tasks" ? b.rows.map((r) => [r.id, r.day ?? ""] as const) : [])));
  const later = (task: string | null) => (task && due.get(task) && due.get(task)! <= today ? addDays(today, 1) : "");
  return faces.map((face, i) => ({
    title: face.title,
    tint: face.tint,
    note,
    page: faces.length > 1 ? `${i + 1}/${faces.length}` : "",
    blocks: face.blocks.map((b) => ({
      heading: b.heading && (named || (b.lines.some((l) => l.big) && b.heading !== face.title)) ? b.heading : "",
      empty: b.lines.length || b.buttons.length ? "" : b.empty,
      lines: b.lines.map((l) => ({ id: l.id, title: l.title, detail: l.detail, late: l.late, big: l.big, wrap: l.wrap, app: l.app, web: l.web, task: l.task ?? "", later: later(l.task) })),
      buttons: b.buttons.map((x) => ({ label: x.label, app: x.app })),
    })),
  }));
}

/** The room inside iOS's three widget sizes on a phone this tall (in points, after the system's own 16-point margins). From Apple's size table. */
export function iosRooms(screenHeight: number): { small: number; medium: number; large: number } {
  const [half, whole] = ([[926, 170, 382], [896, 169, 379], [844, 158, 354], [812, 155, 345], [0, 148, 324]] as const).find(([h]) => screenHeight >= h)!.slice(1) as [number, number];
  return { small: half - 32, medium: half - 32, large: whole - 32 };
}

/** When a home-screen widget changes by itself. */
export const homeMoments = (feeds: readonly WidgetFeed[], now: Date) => widgetMoments(feeds, now, 8);
