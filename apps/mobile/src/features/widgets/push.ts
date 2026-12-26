import { NO_TAPS, type HomeData, type Taps } from "./store";

/** Web and tests have no home-screen widgets. */
export async function pushWidgets(_data: HomeData): Promise<void> {}
export async function drainTaps(): Promise<Taps> {
  return NO_TAPS;
}
