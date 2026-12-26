import "expo-router/entry";
import { LogBox, Platform } from "react-native";

import { defineRefreshTask } from "./src/features/widgets/background";

// Development builds only: known, harmless notices that would otherwise put a warning bar over every screen (two link schemes on purpose,
// no background tasks in the iOS simulator, native events sent before a screen listens). Anything else still shows.
if (__DEV__) {
  LogBox.ignoreLogs([
    "Linking found multiple possible URI schemes",
    "Background tasks are not supported on iOS simulators",
    /^Sending `(websocketMessage|onAnimatedValueUpdate)` with no listeners registered/,
  ]);
}

// Android runs the widget task handler in the background, even with the app closed, so it is registered here at startup rather than from
// a screen. iOS may start the app only to refresh the widgets, so that task is named here too. Expo Go and older builds have no widget
// module: skip quietly.
if (Platform.OS === "android") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("./src/features/widgets/android") as typeof import("./src/features/widgets/android")).registerAndroidWidgets();
  } catch {
    /* no native widget module in this build */
  }
}
defineRefreshTask();
