import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WIDGET_BUTTONS, WIDGET_NAMES, WIDGET_SCHEME } from "@untitled/logic";

/**
 * The widgets are registered by name in apps/mobile/app.json (for WidgetKit and for Android) and drawn by name in code. If the two ever
 * disagree a widget silently never appears, so this test fails first.
 */
const app = JSON.parse(readFileSync(new URL("../../../mobile/app.json", import.meta.url), "utf8")) as {
  expo: { scheme: string[]; plugins: (string | [string, { widgets?: { name: string; ios?: { supportedFamilies: string[] } }[] }])[] };
};
const widgetsOf = (plugin: string) => {
  const entry = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === plugin);
  return (Array.isArray(entry) ? (entry[1].widgets ?? []) : []).map((w) => w.name).sort();
};
const names = Object.values(WIDGET_NAMES).sort();

describe("home-screen widget configuration", () => {
  it("registers the same widgets on iOS and Android as the code draws", () => {
    expect(widgetsOf("expo-widgets")).toEqual(names);
    expect(widgetsOf("react-native-android-widget")).toEqual(names);
  });

  it("only declares iOS sizes there is a drawing for", () => {
    const entry = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === "expo-widgets");
    const sizes = new Set(["systemSmall", "systemMedium", "systemLarge"]);
    for (const w of Array.isArray(entry) ? (entry[1].widgets ?? []) : []) {
      for (const family of w.ios?.supportedFamilies ?? []) expect(sizes.has(family)).toBe(true);
    }
  });

  it("points every tap at the app's own scheme", () => {
    expect(WIDGET_SCHEME).toBe(`${app.expo.scheme[0]}://`);
    for (const b of Object.values(WIDGET_BUTTONS)) expect(b.app.startsWith("/")).toBe(true);
  });
});
