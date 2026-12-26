import { describe, expect, it, vi } from "vitest";
import { READY_WIDGETS, homePages } from "@untitled/logic/homeWidgets";
import type { WidgetFeed, WidgetRow } from "@untitled/logic/customWidgets";

/**
 * Draws the app's Android widgets with the library's own code, short of the native bitmap. An error in this step leaves a widget on the home
 * screen with nothing in it, see-through, and nobody is told: 10.0.0 shipped that way, as only the iPhone could be tried.
 */
const LIB = vi.hoisted(() => new URL("../../../mobile/node_modules/react-native-android-widget/lib/module", import.meta.url).href);
vi.mock("../../../mobile/node_modules/react-native-android-widget", async () => ({
  ...(await import(/* @vite-ignore */ `${LIB}/widgets/FlexWidget.js`)),
  ...(await import(/* @vite-ignore */ `${LIB}/widgets/TextWidget.js`)),
}));

type Tree = { type: string; props: { backgroundColor?: string; text?: string; clickAction?: string }; children?: Tree[] };
const { buildWidgetTree } = (await import(/* @vite-ignore */ `${LIB}/api/build-widget-tree.js`)) as { buildWidgetTree: (e: unknown) => Tree };
const { HomeWidget } = await import("../../../mobile/src/features/widgets/android/HomeWidget");

const c = "#112233";
const look = { fg: c, muted: c, late: c, fill: c, onFill: c, button: c, card: new Proxy({}, { get: () => "#e6efe9" }) as Record<WidgetFeed["tint"], string> };
const now = new Date(2026, 11, 26, 9);
const words = { time: () => "9:00" };
const row = (id: string): WidgetRow => ({ id, title: `Row ${id}`, detail: "A detail", app: `/task/${id}`, web: "/x", day: "2026-12-26" });
const feeds = (rows: WidgetRow[]): WidgetFeed[] => READY_WIDGETS.map((w) => ({ ...w, blocks: w.blocks.map((b) => ({ ...b, rows, problem: "" })) }));
const all = (t: Tree): Tree[] => [t, ...(t.children ?? []).flatMap(all)];
const draw = (face: Parameters<typeof HomeWidget>[0]["face"], narrow = false, ticked: string[] = [], moved: Record<string, string> = {}) =>
  buildWidgetTree(HomeWidget({ face, message: "Sign in", look, ticked, moved, narrow }));

describe("Android widgets", () => {
  it.each(READY_WIDGETS.map((w) => w.id))("draws %s with a background and its words, full and empty, at every size", (id) => {
    for (const rows of [[], [row("a")], Array.from({ length: 9 }, (_, i) => row(`t${i}`))]) {
      for (const [room, narrow] of [[82, true], [150, false], [400, false]] as const) {
        const feed = feeds(rows).find((f) => f.id === id)!;
        for (const face of homePages(feed, now, words, { room, narrow })) {
          const tree = draw(face, narrow, ["a"], { t0: "2026-12-27" });
          expect(tree.props.backgroundColor).toBe("#e6efe9");
          expect(all(tree).some((t) => t.props.text === face.title)).toBe(true);
          for (const l of face.blocks.flatMap((b) => b.lines)) expect(all(tree).some((t) => t.props.text === l.title)).toBe(true);
        }
      }
    }
  });
  it("draws a message when there is nothing to show yet", () => {
    const tree = draw(null);
    expect(tree.props.backgroundColor).toBe("#e6efe9");
    expect(all(tree).some((t) => t.props.text === "Sign in")).toBe(true);
  });
});
