"use no memo"; // see HomeWidget.tsx: nothing in this folder may be compiled with React's memo hooks
import { completeTask, moveTask } from "@untitled/api-client";
import { WIDGET_NAMES } from "@untitled/logic";
import { HOME_WIDGET_TEXT, homePages, pickWidget } from "@untitled/logic/homeWidgets";
import { registerWidgetConfigurationScreen, registerWidgetTaskHandler, requestWidgetUpdate, type WidgetInfo, type WidgetTaskHandlerProps } from "react-native-android-widget";

import { place, readHome, readPages, readPlaced, takePending, turnPage, unplace, widgetWords, writeHome, type HomeData, type Taps } from "../store";
import { syncWidgets } from "../sync";
import { widgetLooks, type WidgetLook } from "../theme";
import { ChooseWidget } from "./ChooseWidget";
import { HomeWidget, LATER, PAD, PAGE, REFRESH, TICK } from "./HomeWidget";
import { api } from "@/lib/api";
import { isoDate } from "@/lib/dates";

/** Narrower than this (dp), a widget is drawn like the small square. */
const NARROW = 200;

/** One placed widget in both looks, cut to the size it has right now. */
async function drawer(home: HomeData) {
  const [placed, pages, words] = await Promise.all([readPlaced(), readPages(), widgetWords()]);
  const looks = widgetLooks();
  const now = new Date();
  const message = !home.signedIn ? HOME_WIDGET_TEXT.signIn : home.feeds === null ? HOME_WIDGET_TEXT.loading : HOME_WIDGET_TEXT.none;
  return (info: WidgetInfo) => {
    const feed = pickWidget(home.feeds ?? [], info.widgetName, placed[String(info.widgetId)]);
    const narrow = info.width < NARROW;
    const all = feed ? homePages(feed, now, words, { room: info.height - PAD * 2, narrow }) : [];
    const face = all[(pages[String(info.widgetId)] ?? 0) % all.length] ?? null;
    const one = (look: WidgetLook) => <HomeWidget face={face} message={message} look={look} ticked={home.ticked} moved={home.moved} narrow={narrow} />;
    return { light: one(looks.light), dark: one(looks.dark) };
  };
}
export const drawOne = async (info: WidgetInfo) => (await drawer(await readHome()))(info);

/** Shows a change on every widget at once, then saves it. When it can't be saved the widgets go back to how they were. */
async function change(apply: (t: Taps) => Taps, undo: (t: Taps) => Taps, save: () => Promise<unknown>) {
  const set = async (to: (t: Taps) => Taps) => {
    const home = await readHome();
    const next = { ...home, ...to({ ticked: home.ticked, moved: home.moved }) };
    await writeHome(next);
    await updateAndroidWidgets(next);
  };
  await set(apply);
  try {
    await save();
  } catch {
    await set(undo);
  }
}

function tick(id: string, done: boolean) {
  const set = (on: boolean) => (t: Taps): Taps => ({ ...t, ticked: on ? [...new Set([...t.ticked, id])] : t.ticked.filter((x) => x !== id) });
  return change(set(done), set(!done), () => completeTask(api, id, { done, today: isoDate() }));
}

/** Puts a to-do off to a day, or with no day back to the one it had. */
async function putOff(id: string, day: string) {
  const { feeds, moved } = await readHome();
  const own = feeds?.flatMap((f) => f.blocks.flatMap((b) => (b.source === "tasks" ? b.rows : []))).find((r) => r.id === id)?.day;
  const to = day || own;
  if (!to) return;
  const set = (d: string | undefined) => (t: Taps): Taps => {
    const { [id]: _was, ...rest } = t.moved;
    return { ...t, moved: d ? { ...rest, [id]: d } : rest };
  };
  await change(set(day), set(moved[id]), () => moveTask(api, id, to));
}

/**
 * Runs when Android adds, resizes or refreshes a widget or one is tapped, with no screen and often with the app closed. It draws from what
 * is on the phone first, so there is always something to see; the half-hourly update then asks the server, as the app itself would.
 */
async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === "WIDGET_DELETED") return unplace(widgetInfo.widgetId);
  if (widgetAction === "WIDGET_CLICK") {
    if (clickAction === TICK && typeof clickActionData?.id === "string") return tick(clickActionData.id, clickActionData.done === true);
    if (clickAction === LATER && typeof clickActionData?.id === "string") return putOff(clickActionData.id, String(clickActionData.day ?? ""));
    if (clickAction === PAGE) {
      await turnPage(widgetInfo.widgetId);
      return renderWidget(await drawOne(widgetInfo));
    }
    if (clickAction !== REFRESH) return;
  }
  if (widgetAction === "WIDGET_ADDED" && widgetInfo.widgetName === WIDGET_NAMES.mine) {
    const id = await takePending();
    if (id) await place(widgetInfo.widgetId, id);
  }
  renderWidget(await drawOne(widgetInfo));
  if ((widgetAction === "WIDGET_UPDATE" || widgetAction === "WIDGET_CLICK") && (await readHome()).signedIn) await syncWidgets({ force: widgetAction === "WIDGET_CLICK" }).catch(() => undefined);
}

/** Call once at startup (see apps/mobile/index.ts) so Android can reach the handler even when the app isn't open. */
export function registerAndroidWidgets() {
  registerWidgetTaskHandler(widgetTaskHandler);
  registerWidgetConfigurationScreen(ChooseWidget);
}

/** Redraws every widget on the home screen. */
export async function updateAndroidWidgets(home: HomeData) {
  const draw = await drawer(home);
  await Promise.all(Object.values(WIDGET_NAMES).map((widgetName) => requestWidgetUpdate({ widgetName, renderWidget: draw })));
}
