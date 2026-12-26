import { requireOptionalNativeModule } from "expo";

import { NO_TAPS, type HomeData, type Taps } from "./store";

/** The widget code is loaded only when the native module exists, so Expo Go and older builds keep working and simply have no widgets. */
const ios = () => {
  if (!requireOptionalNativeModule("ExpoWidgets")) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("./ios") as typeof import("./ios");
};

export async function pushWidgets(data: HomeData): Promise<void> {
  await ios()?.updateIosWidgets(data);
}
/** What was tapped on a widget since the last time: it can't save anything itself. */
export async function drainTaps(): Promise<Taps> {
  return (await ios()?.readIosTaps()) ?? NO_TAPS;
}
