import { WIDGET_NAMES } from "@untitled/logic";

import { setPending } from "./store";

/** Asks the launcher to add "My widget"; when it lands it shows this one. False when the launcher can't, or this build has no widgets. */
export async function placeOnHomeScreen(id: string): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestPinWidget } = require("react-native-android-widget") as typeof import("react-native-android-widget");
    await setPending(id);
    return await requestPinWidget({ widgetName: WIDGET_NAMES.mine });
  } catch {
    return false;
  }
}
