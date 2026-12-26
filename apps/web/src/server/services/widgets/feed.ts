import "server-only";
import { HEALTH_GOALS, fmtDuration, fmtNumber, journalStreak, widgetText } from "@untitled/logic";
import { addDays, toDate } from "@untitled/logic/dates";
import { CUSTOM_WIDGET_LIMITS as L, type CustomWidget, type WidgetBlock, type WidgetFeed, type WidgetFeedBlock, type WidgetRow } from "@untitled/logic/customWidgets";
import { localDateIn } from "@untitled/logic/youdo";
import * as repo from "../../repositories/customWidgets.repository";
import * as rss from "../../repositories/rss.repository";
import { ServiceError } from "../../errors";
import { listComposioItems, upcomingGoogleEvents } from "../composio";
import { getHealth } from "../health/health.service";
import { listZoho } from "../integrations/zoho";

/**
 * What a widget's blocks show, read as the person (Row-Level Security, their own Google and Zoho sign-in). Nothing here goes to an AI.
 * A few rows more than shown are sent along, so the device can move on when an event ends or the day changes.
 */
const TITLE = 160;
const DETAIL = 120;
const flat = (s: string | null | undefined, n: number) => widgetText(s ?? "", n);
/** Names are kept as they are, only on one line. */
const line = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

const WORKSPACE = "/workspace";

async function calendar(userId: string, b: WidgetBlock, zone: string): Promise<{ rows: WidgetRow[]; problem: string }> {
  const find = { match: b.match, limit: b.count + L.spare };
  let problem = "";
  const [own, google] = await Promise.all([
    b.show === "google" ? [] : repo.events(userId, find),
    b.show === "naazhi"
      ? []
      : upcomingGoogleEvents(userId, b.match, find.limit).catch((e: unknown) => {
          // Both calendars were asked for: Naazhi's own events still show when Google isn't connected.
          if (b.show === "google") problem = e instanceof ServiceError ? e.message : "Google Calendar could not be read.";
          return [];
        }),
  ]);
  const live = new Set(google.map((g) => g.id));
  const rows: WidgetRow[] = [
    // An event that was imported from Google and is also read live would show twice.
    ...own
      .filter((e) => !(e.google_id && live.has(e.google_id)))
      .map((e) => ({
        id: e.id,
        title: line(e.title, TITLE) || "(no title)",
        detail: line(e.location, DETAIL),
        all_day: e.all_day,
        start: e.all_day ? localDateIn(zone, toDate(e.start_at).getTime()) : toDate(e.start_at).toISOString(),
        end: e.all_day ? localDateIn(zone, toDate(e.end_at ?? e.start_at).getTime()) : toDate(e.end_at ?? e.start_at).toISOString(),
        app: "/todo?view=calendar",
        web: "/dashboard/calendar",
      })),
    ...google.map((e) => ({ id: `google-${e.id}`, title: line(e.title, TITLE), detail: line(e.location, DETAIL), all_day: e.all_day, start: e.start, end: e.end, app: WORKSPACE, web: e.url })),
  ];
  const at = (r: WidgetRow) => Date.parse(r.all_day ? `${r.start}T00:00:00Z` : r.start!);
  return { rows: rows.sort((x, y) => at(x) - at(y)).slice(0, find.limit), problem };
}

async function health(userId: string, b: WidgetBlock, today: string): Promise<WidgetRow[]> {
  const d = (await getHealth(userId, 2)).find((x) => x.day === today);
  if (!d) return [];
  const row = (id: string, title: string | null, detail: string): WidgetRow[] => (title === null ? [] : [{ id, title, detail, day: today, app: "/health", web: "/dashboard/health" }]);
  const all = [
    ...row("steps", d.steps === null ? null : fmtNumber(d.steps), `steps of ${fmtNumber(HEALTH_GOALS.steps)}`),
    ...row("sleep", d.sleep_minutes === null ? null : fmtDuration(d.sleep_minutes), "sleep"),
    ...row("distance", d.distance_m === null ? null : d.distance_m >= 1000 ? `${(d.distance_m / 1000).toFixed(1)} km` : `${d.distance_m} m`, "distance"),
    ...row("energy", d.active_kcal === null ? null : `${fmtNumber(d.active_kcal)} kcal`, "active energy"),
  ];
  return b.show === "all" ? all : all.filter((r) => r.id === b.show);
}

async function journal(userId: string, b: WidgetBlock, today: string): Promise<WidgetRow[]> {
  const web = (day: string) => `/dashboard/journal?d=${day}`;
  if (b.show === "streak") {
    const days = await repo.entryDays(userId, 400);
    const n = journalStreak(days, today);
    return n ? [{ id: "streak", title: `${n} ${n === 1 ? "day" : "days"}`, detail: days.includes(today) ? "Written today" : "Write today to keep it", app: "/journal", web: web(today) }] : [];
  }
  const found = await repo.entries(userId, { match: b.match, limit: b.count, onDay: b.show === "onthisday" ? today.slice(5) : null, today });
  return found.map((e) => ({ id: e.id, title: flat(e.body, TITLE), detail: "", day: e.entry_date, app: `/journal/${e.id}`, web: web(e.entry_date) }));
}

const outside = (rows: { id: string; title: string; subtitle: string; url: string | null }[], home: string): WidgetRow[] =>
  rows.map((r) => ({ id: r.id, title: line(r.title, TITLE), detail: line(r.subtitle, DETAIL), app: WORKSPACE, web: r.url?.startsWith("https://") ? r.url : home }));

async function rowsOf(userId: string, b: WidgetBlock, zone: string, today: string): Promise<{ rows: WidgetRow[]; problem: string }> {
  const some = (rows: WidgetRow[]) => ({ rows, problem: "" });
  const pinned = b.show === "pinned";
  switch (b.source) {
    case "calendar":
      return calendar(userId, b, zone);
    case "tasks": {
      // One day further than shown, for when this day is over.
      const until = b.show === "open" ? null : addDays(today, b.show === "week" ? 7 : 1);
      const found = await repo.tasks(userId, { match: b.match, limit: b.count + L.spare, until });
      return some(found.map((t) => ({ id: t.id, title: line(t.title, TITLE), detail: "", day: t.due_date, time: t.remind_time, app: `/task/${t.id}`, web: `/dashboard/todo?task=${t.id}` })));
    }
    case "notes":
      return some((await repo.notes(userId, { match: b.match, limit: b.count, pinned })).map((n) => ({ id: n.id, title: line(n.title, TITLE) || "Untitled", detail: flat(n.body, DETAIL), app: `/note/${n.id}`, web: `/dashboard/notes?note=${n.id}` })));
    case "journal":
      return some(await journal(userId, b, today));
    case "chats":
      return some((await repo.chats(userId, { match: b.match, limit: b.count, pinned })).map((c) => ({ id: c.id, title: line(c.title, TITLE) || "Chat", detail: "", day: localDateIn(zone, toDate(c.updated_at).getTime()), app: `/chat?chat=${c.id}`, web: `/dashboard/chat?c=${c.id}` })));
    case "health":
      return some(await health(userId, b, today));
    case "news": {
      const found = await rss.listItems(userId, { filter: b.show === "starred" ? "starred" : "unread", limit: b.count, ...(b.match ? { search: b.match } : {}) });
      return some(found.map((i) => ({ id: i.id, title: line(i.title, TITLE), detail: line(i.feed_title, DETAIL), app: `/reader/${i.id}`, web: "/dashboard/workspace/reader" })));
    }
    case "mail":
      return some(outside((await listComposioItems(userId, "gmail", b.show, b.match)).rows.slice(0, b.count), "https://mail.google.com/"));
    case "zoho": {
      const [service, view] = b.show.split(":") as [string, string];
      const found = await listZoho(userId, service, view, b.match);
      return some(outside(found.rows.slice(0, b.count), found.openUrl));
    }
    default:
      return some([]); // countdown, text and buttons need nothing read
  }
}

async function blockFeed(userId: string, b: WidgetBlock, zone: string, today: string): Promise<WidgetFeedBlock> {
  try {
    return { ...b, ...(await rowsOf(userId, b, zone, today)) };
  } catch (e) {
    // One service that can't be read never empties the others. Our own words are for the person; anything else stays in the log.
    if (!(e instanceof ServiceError)) console.error("widget block failed", b.source, e instanceof Error ? e.name : "unknown error");
    return { ...b, rows: [], problem: e instanceof ServiceError ? e.message : "This could not be read just now." };
  }
}

/** The feeds of several widgets. The same block in two widgets is read once. */
export async function feedsFor(userId: string, widgets: readonly CustomWidget[], zone: string): Promise<WidgetFeed[]> {
  const today = localDateIn(zone);
  const read = new Map<string, Promise<WidgetFeedBlock>>();
  const once = (b: WidgetBlock) => {
    const key = JSON.stringify(b);
    const p = read.get(key) ?? blockFeed(userId, b, zone, today);
    read.set(key, p);
    return p;
  };
  return Promise.all(widgets.map(async (w) => ({ ...w, blocks: await Promise.all(w.blocks.map(once)) })));
}
