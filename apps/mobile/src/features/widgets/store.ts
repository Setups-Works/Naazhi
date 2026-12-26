import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WidgetFeed } from "@untitled/logic/customWidgets";

import { CLOCK_KEY, PAGES_KEY, PENDING_KEY, PENDING_MS, PLACED_KEY, WIDGET_STORE_KEY } from "./constants";

/** What was changed on a widget, by to-do: shown there at once, still being saved or waiting for the next refresh. */
export type Taps = {
  ticked: string[];
  /** Put off, and to which day (YYYY-MM-DD). */
  moved: Record<string, string>;
};
export const NO_TAPS: Taps = { ticked: [], moved: {} };

/** What the home-screen widgets draw from. */
export type HomeData = Taps & {
  signedIn: boolean;
  /** Null until the first answer from the server. */
  feeds: WidgetFeed[] | null;
};
export const SIGNED_OUT: HomeData = { signedIn: false, feeds: null, ...NO_TAPS };

async function read<T>(key: string, empty: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : empty;
  } catch {
    return empty;
  }
}
const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);

export const readHome = async (): Promise<HomeData> => ({ ...SIGNED_OUT, ...(await read<Partial<HomeData>>(WIDGET_STORE_KEY, {})) });
export const writeHome = (d: HomeData) => write(WIDGET_STORE_KEY, d);

/** How a clock time is written, the way the person set it. */
export const saveClock = (format: string) => write(CLOCK_KEY, format);
export async function widgetWords(): Promise<{ time: (d: Date) => string }> {
  const h24 = (await read(CLOCK_KEY, "12h")) === "24h";
  return {
    time: (d) =>
      h24
        ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })
        : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase(),
  };
}

/* Android only: an iPhone keeps the choice itself. */
type Placed = Record<string, string>;
export const readPlaced = () => read<Placed>(PLACED_KEY, {});
export const place = async (widgetId: number, id: string) => write(PLACED_KEY, { ...(await readPlaced()), [widgetId]: id });
export async function unplace(widgetId: number) {
  const { [String(widgetId)]: _gone, ...rest } = await readPlaced();
  await write(PLACED_KEY, rest);
}
/** Which page each widget is on. Drawing takes the remainder, so it may simply count on. */
export const readPages = () => read<Record<string, number>>(PAGES_KEY, {});
export const turnPage = async (widgetId: number) => {
  const pages = await readPages();
  await write(PAGES_KEY, { ...pages, [widgetId]: (pages[String(widgetId)] ?? 0) + 1 });
};
export const setPending = (id: string) => write(PENDING_KEY, { id, at: Date.now() });
/** The widget that was just sent to the home screen, once. */
export async function takePending(): Promise<string | null> {
  const p = await read<{ id: string; at: number } | null>(PENDING_KEY, null);
  if (p) await AsyncStorage.removeItem(PENDING_KEY).catch(() => undefined);
  return p && Date.now() - p.at < PENDING_MS ? p.id : null;
}
