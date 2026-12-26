import { describe, expect, it } from "vitest";
import { drawWidget, fitWidget, guessWidget, newBlock, widgetMoments, widgetSays, widgetSizeFor, WIDGET_SIZES, type WidgetFeed, type WidgetFeedBlock, type WidgetRow } from "./customWidgets";

const words = { time: (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);
const row = (r: Partial<WidgetRow> & { id: string }): WidgetRow => ({ title: r.id, detail: "", app: "/a", web: "/w", ...r });
const feed = (b: Partial<WidgetFeedBlock> & Pick<WidgetFeedBlock, "source">, rows: WidgetRow[] = [], details = true): WidgetFeed => ({ id: "w", title: "W", tint: "blue", details, blocks: [{ ...newBlock(b.source), ...b, rows, problem: b.problem ?? "" }] });
const event = (id: string, from: Date, to: Date) => row({ id, start: from.toISOString(), end: to.toISOString() });

describe("custom widgets", () => {
  const meetings = feed({ source: "calendar", count: 2 }, [event("a", at(14, 9), at(14, 10)), event("b", at(14, 11), at(14, 12)), event("c", at(15, 9), at(15, 10))]);

  it("shows the next meetings and moves on when one is over", () => {
    const lines = (now: Date) => drawWidget(meetings, now, words).blocks[0]!.lines.map((l) => `${l.id} ${l.detail}`);
    expect(lines(at(14, 8))).toEqual(["a Today, 09:00", "b Today, 11:00"]);
    expect(lines(at(14, 9, 30))).toEqual(["a Now, until 10:00", "b Today, 11:00"]);
    expect(lines(at(14, 10))).toEqual(["b Today, 11:00", "c Tomorrow, 09:00"]);
  });

  it("knows when to be drawn again", () => {
    expect(widgetMoments([meetings], at(14, 9, 30)).map((d) => `${d.getDate()} ${words.time(d)}`)).toEqual(["14 09:30", "14 10:00", "14 11:00", "14 12:00", "15 00:00", "15 09:00", "15 10:00", "16 00:00"]);
    expect(widgetMoments([meetings], at(14, 9, 30), 3)).toHaveLength(3);
  });

  it("keeps an all-day event until its last day is over", () => {
    const f = feed({ source: "calendar" }, [row({ id: "trip", all_day: true, start: "2026-12-14", end: "2026-12-15" })]);
    expect(drawWidget(f, at(15, 23), words).blocks[0]!.lines[0]!.detail).toBe("Today, all day");
    expect(drawWidget(f, at(16, 0, 1), words).blocks[0]!.lines).toEqual([]);
  });

  it("turns today's to-dos into overdue ones after midnight, and leaves out ticked ones", () => {
    const f = feed({ source: "tasks", show: "today" }, [row({ id: "x", day: "2026-12-14", time: "17:00" }), row({ id: "y", day: "2026-12-15" })]);
    expect(drawWidget(f, at(14, 8), words).blocks[0]!.lines.map((l) => [l.id, l.late, l.detail, l.task])).toEqual([["x", false, "Today, 17:00", "x"]]);
    expect(drawWidget(f, at(15, 0, 1), words).blocks[0]!.lines.map((l) => [l.id, l.late])).toEqual([["x", true], ["y", false]]);
    expect(drawWidget(f, at(15, 0, 1), words, ["x"]).blocks[0]!.lines.map((l) => l.id)).toEqual(["y"]);
  });

  it("never shows yesterday's health as today's, and says why something is missing", () => {
    const f = feed({ source: "health" }, [row({ id: "steps", title: "5,000", day: "2026-12-14" })]);
    expect(drawWidget(f, at(14, 20), words).blocks[0]!.lines).toHaveLength(1);
    expect(drawWidget(f, at(15, 1), words).blocks[0]).toMatchObject({ lines: [], empty: "Open Health in the app to sync" });
    expect(drawWidget(feed({ source: "mail", problem: "Connect Gmail first." }), at(14, 1), words).blocks[0]!.empty).toBe("Connect Gmail first.");
  });

  it("counts down, and hides the second line when details are off", () => {
    expect(drawWidget(feed({ source: "countdown", text: "Launch", date: "2026-12-24" }), at(14, 9), words).blocks[0]).toMatchObject({ heading: "Launch", lines: [{ title: "10 days", big: true }] });
    expect(drawWidget(feed({ source: "notes" }, [row({ id: "n", detail: "body" })], false), at(14, 9), words).blocks[0]!.lines[0]!.detail).toBe("");
  });
});

describe("widget sizes", () => {
  const tasks = (n: number) => Array.from({ length: n }, (_, i) => row({ id: `t${i}`, day: "2026-12-14" }));
  const face = (f: WidgetFeed) => drawWidget(f, at(14, 8), words);
  it("fits two meetings with their times in the smallest size", () => {
    const f = fitWidget(face(feed({ source: "calendar", count: 2 }, [event("a", at(14, 9), at(14, 10)), event("b", at(14, 11), at(14, 12))])), WIDGET_SIZES.small.room);
    expect(f.more).toBe(0);
    expect(f.blocks[0]!.lines.map((l) => l.detail)).toEqual(["Today, 09:00", "Today, 11:00"]);
  });
  it("drops second lines before rows, and says how many rows are left out", () => {
    const f = face(feed({ source: "tasks", show: "today", count: 8 }, tasks(8)));
    const small = fitWidget(f, WIDGET_SIZES.small.room);
    expect([small.blocks[0]!.lines.length, small.more, small.blocks[0]!.lines[0]!.detail]).toEqual([3, 5, ""]);
    expect(fitWidget(f, WIDGET_SIZES.large.room).more).toBe(0);
    expect(widgetSizeFor(f)).toBe("large");
  });
  it("keeps something of every part, without headings when that saves a row", () => {
    const two: WidgetFeed = { ...feed({ source: "calendar", count: 2 }, [event("a", at(14, 9), at(14, 10)), event("b", at(14, 11), at(14, 12))]) };
    const f = fitWidget(face({ ...two, blocks: [...two.blocks, ...feed({ source: "tasks", show: "today", count: 3 }, tasks(3)).blocks] }), WIDGET_SIZES.medium.room);
    expect(f.blocks.map((b) => [b.heading, b.lines.length])).toEqual([["", 1], ["", 2]]);
    expect(f.more).toBe(2);
  });
  it("gives a long entry the lines that are left", () => {
    const f = face(feed({ source: "text", text: "Breathe" }));
    expect(fitWidget(f, WIDGET_SIZES.small.room).blocks[0]!.lines[0]!.wrap).toBe(4);
    expect(widgetSizeFor(f)).toBe("medium");
  });
});

describe("a sentence without the AI", () => {
  it("reads the request it was made for", () => {
    expect(guessWidget("create my next 2 meeting in my widget from google calendar or our calendar")).toMatchObject({ title: "Next meetings", blocks: [{ source: "calendar", show: "both", count: 2 }] });
    expect(guessWidget("only my google calendar events")!.blocks[0]).toMatchObject({ show: "google", count: 3 });
  });
  it("splits several things into blocks, each with its own number", () => {
    const w = guessWidget("next two meetings, 4 overdue tasks and my journal streak")!;
    expect(w.blocks.map((b) => [b.source, b.show, b.count])).toEqual([["calendar", "both", 2], ["tasks", "overdue", 4], ["journal", "streak", 3]]);
    expect(widgetSays(w)).toContain("Next 2 events");
  });
  it("gives up rather than invent one", () => {
    expect(guessWidget("something pretty")).toBeNull();
  });
});
