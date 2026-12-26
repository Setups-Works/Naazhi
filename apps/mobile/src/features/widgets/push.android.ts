import { NO_TAPS, type HomeData, type Taps } from "./store";

/** Redraws the App Widgets on the home screen. Loaded lazily with failures swallowed, so builds without the native part simply have no widgets. */
export async function pushWidgets(data: HomeData): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await (require("./android") as typeof import("./android")).updateAndroidWidgets(data);
  } catch {
    /* no native widget module in this build */
  }
}
/** Android saves a tap the moment it is made. */
export async function drainTaps(): Promise<Taps> {
  return NO_TAPS;
}
