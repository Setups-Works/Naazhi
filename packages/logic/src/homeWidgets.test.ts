import { describe, expect, it } from "vitest";
import type { WidgetFeed, WidgetRow } from "./customWidgets";
import { homePages, iosRooms, ownWidgets, pickWidget, READY_WIDGETS } from "./homeWidgets";
import { WIDGET_NAMES } from "./widgets";

const words = { time: (d: Date) => d.toTimeString().slice(0, 5) };
const now = new Date(2026, 11, 14, 9);
const row = (id: string, change: Partial<WidgetRow> = {}): WidgetRow => ({ id, title: id, detail: "", app: `/task/${id}`, web: "/x", ...change });
const ready = (id: string, rows: WidgetRow[][]): WidgetFeed => {
  const w = READY_WIDGETS.find((x) => x.id === id)!;
  return { ...w, blocks: w.blocks.map((b, i) => ({ ...b, rows: rows[i] ?? [], problem: "" })) };
};
const small = { room: iosRooms(852).small, narrow: true };

describe("home-screen widgets", () => {
  const homeFace = (...args: Parameters<typeof homePages>) => homePages(...args)[0]!;
  it("spreads today's to-dos over pages, each of them once and in order", () => {
    const pages = homePages(ready(WIDGET_NAMES.tasks, [Array.from({ length: 8 }, (_, i) => row(`t${i}`, { day: "2026-12-14" }))]), now, words, small);
    expect(pages[0]!.blocks[0]!.lines.length).toBeLessThan(5);
    expect(pages.flatMap((p) => p.blocks.flatMap((b) => b.lines.map((l) => l.id)))).toEqual(Array.from({ length: 8 }, (_, i) => `t${i}`));
    expect(pages.map((p) => p.page)).toEqual(pages.map((_, i) => `${i + 1}/${pages.length}`));
  });
  it("has one page without a number when everything fits, also when there is nothing", () => {
    for (const rows of [[], [row("a", { day: "2026-12-14" })]]) expect(homePages(ready(WIDGET_NAMES.tasks, [rows]), now, words, small).map((p) => p.page)).toEqual([""]);
  });
  it("brings the parts of a widget that didn't fit on a later page", () => {
    const w = { ...ready(WIDGET_NAMES.tasks, [Array.from({ length: 5 }, (_, i) => row(`t${i}`, { day: "2026-12-14" }))]), id: "own" };
    const both = { ...w, blocks: [...w.blocks, { ...w.blocks[0]!, source: "notes" as const, show: "recent", rows: [row("n0"), row("n1"), row("n2")] }] };
    const ids = homePages(both, now, words, small).flatMap((p) => p.blocks.flatMap((b) => b.lines.map((l) => l.id)));
    expect([...ids].sort()).toEqual(["n0", "n1", "n2", "t0", "t1", "t2", "t3", "t4"]);
  });
  it("lets only a to-do of today or before be put off to tomorrow", () => {
    const f = homeFace({ ...ready(WIDGET_NAMES.tasks, []), blocks: [{ ...ready(WIDGET_NAMES.tasks, []).blocks[0]!, show: "open", rows: [row("late", { day: "2026-12-01" }), row("now", { day: "2026-12-14" }), row("soon", { day: "2026-12-16" }), row("none")] }] }, now, words, { room: 400, narrow: false });
    expect(f.blocks[0]!.lines.map((l) => l.later)).toEqual(["2026-12-15", "2026-12-15", "", ""]);
  });
  it("holds no null, which iOS cannot keep", () => {
    for (const w of READY_WIDGETS) expect(JSON.stringify(homeFace(ready(w.id, [[row("a", { day: "2026-12-14" })]]), now, words, small))).not.toContain("null");
  });
  it("puts the writing streak beside the journal's title", () => {
    const f = homeFace(ready(WIDGET_NAMES.journal, [[row("e", { title: "Slow morning", day: "2026-12-14" })], [row("streak", { title: "3 days" })]]), now, words, small);
    expect([f.note, f.blocks.length, f.blocks[0]!.lines[0]!.title]).toEqual(["3 days", 1, "Slow morning"]);
  });
  it("shows one button where only one place can be opened", () => {
    expect(homeFace(ready(WIDGET_NAMES.quick, []), now, words, small).blocks[0]!.buttons).toHaveLength(1);
    expect(homeFace(ready(WIDGET_NAMES.quick, []), now, words, { ...small, narrow: false }).blocks[0]!.buttons).toHaveLength(3);
  });
  it("falls back to the first own widget when the chosen one is gone", () => {
    const own = { ...ready(WIDGET_NAMES.quick, []), id: "mine-1" };
    const feeds = [ready(WIDGET_NAMES.tasks, [[]]), own];
    expect(ownWidgets(feeds)).toEqual([own]);
    expect(pickWidget(feeds, WIDGET_NAMES.mine, "deleted")).toBe(own);
    expect(pickWidget([feeds[0]!], WIDGET_NAMES.mine, null)).toBeNull();
    expect(pickWidget(feeds, WIDGET_NAMES.tasks, null)?.id).toBe(WIDGET_NAMES.tasks);
  });
});
