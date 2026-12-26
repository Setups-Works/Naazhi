import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

import { REFRESH_MINUTES, REFRESH_TASK } from "./constants";
import { syncWidgets } from "./sync";

/**
 * iPhone only: now and then iOS wakes the app for a moment, and the widgets get fresh data and hand over what was ticked on them. Android
 * needs none of this, its widgets ask for their own update every half hour. Builds without the native part skip it.
 */
const ready = Platform.OS === "ios" && !!requireOptionalNativeModule("ExpoBackgroundTask") && !!requireOptionalNativeModule("ExpoTaskManager");
/* eslint-disable @typescript-eslint/no-require-imports */
const tasks = () => require("expo-task-manager") as typeof import("expo-task-manager");
const background = () => require("expo-background-task") as typeof import("expo-background-task");
/* eslint-enable @typescript-eslint/no-require-imports */

/** Must run as the app starts (apps/mobile/index.ts), as iOS may start it only for this. */
export function defineRefreshTask() {
  if (!ready) return;
  const { BackgroundTaskResult } = background();
  tasks().defineTask(REFRESH_TASK, async () => {
    try {
      await syncWidgets({ force: true });
      return BackgroundTaskResult.Success;
    } catch {
      return BackgroundTaskResult.Failed;
    }
  });
}

/** On while someone is signed in. */
export async function setRefreshTask(on: boolean) {
  if (!ready) return;
  try {
    const registered = await tasks().isTaskRegisteredAsync(REFRESH_TASK);
    if (on && !registered) await background().registerTaskAsync(REFRESH_TASK, { minimumInterval: REFRESH_MINUTES });
    if (!on && registered) await background().unregisterTaskAsync(REFRESH_TASK);
  } catch {
    /* background refresh is switched off for the app: it still refreshes when opened */
  }
}
