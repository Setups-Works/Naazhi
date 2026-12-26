# features/widgets (app)

**Does:** the person's own widgets (Workspace, chat) and the home-screen widgets on iOS (WidgetKit via `expo-widgets`) and Android (App Widgets via `react-native-android-widget`): **My widget** (any widget the person made; which one is chosen on the home screen), **Today**, **Write**, **Health today**, **Journal**. The home-screen part **needs a development or release build** (not Expo Go), and a new store build when `app.json` changes.

**How it works:** all five home-screen widgets are the same kind of thing. The server sends one feed (`GET /api/v1/widgets?home=1`: the ready-made ones from `READY_WIDGETS`, then the person's), and shared code decides what is on screen at a moment and what fits (`packages/logic/src/customWidgets.ts`: `drawWidget`, `fitWidget`, `WIDGET_PARTS`; `homeWidgets.ts`: `homeFace`, `iosRooms`, `homeMoments`). The web board, the phone board and both native drawings use it, so they agree.

```
features/widgets/
  WidgetsBoard · WidgetForm · WidgetCard   Workspace: create (in chat), build by hand, live cards at real sizes
  WidgetDraft                              a widget drafted in chat, with "Customise"
  queries.ts                               the shared API client; a change also refreshes the home screen
  store.ts                                 what the widgets draw from (feeds, ticked), the clock format, Android's choice per placed widget
  sync.ts                                  syncWidgets(): saves ticks, reads the feed, redraws · clearWidgets() on sign-out
  useWidgetSync.ts                         mount once (app/_layout.tsx): on sign-in, opening, returning and leaving the app
  background.ts                            iOS background refresh (expo-background-task); registered in apps/mobile/index.ts
  place(.android).ts                       "Add to home screen": Android asks the launcher, iOS shows the steps
  push(.ios|.android).ts                   platform delivery; loads the native part only when it is in the build
  theme.ts                                 light and dark colours from the app's tokens; both go along, so a widget follows the phone
  ios/HomeWidget.tsx                       the one iOS drawing (a self-contained 'widget' function) and the five widgets using it
  android/HomeWidget.tsx, index.tsx        the one Android drawing, and the handler for updates and taps
  android/ChooseWidget.tsx                 Android's "Which widget?" screen
```

**Ticking.** Android runs our code on a tap: the to-do is crossed out, saved at once, and put back if that fails. iOS runs only the widget's own function: the tick is kept in the widget (`ticked` in its timeline entry) and saved when the app next opens or iOS runs the background refresh. Until then other devices don't know.

**Tomorrow and pages.** A to-do row also has "Tomorrow" (then "Undo") where there is room, saved the same way as a tick. When more fits than one page, the header shows "1/2 ›" and turns the page in place.

**Links** use `WIDGET_SCHEME` (`naazhi://`). The old `untitled://` still opens the app; keep both in `app.json`.

**Patched library.** `patches/expo-widgets@58.0.27.patch` keeps a tick or a page turn when iOS moves to the widget's next moment. When upgrading `expo-widgets`, check that and drop or redo the patch.

**Rules**

- **iOS keeps props where `null` can't be stored**, so everything goes in as one JSON string. The `'widget'` function must reference nothing outside itself except the SwiftUI components.
- The small iOS size opens one place only (WidgetKit allows no more); ticks work in every size. Larger sizes open each row.
- A widget is drawn from fixed row heights and only the rows that fit. Change `WIDGET_PARTS`, not a number in one drawing.
- iOS gets up to eight coming moments (an event starts or ends, a day begins) so it stays right without the app. Android redraws every half hour and asks the server itself.
- Names: `WIDGET_NAMES` and both lists in `app.json` must agree (`apps/web/tests/unit/widget-config.test.ts`).
- **Every file in `android/` starts with `"use no memo"`.** The widget renderer calls components as plain functions; the React Compiler's hooks would throw and leave the widget blank.
- **No `null` in a nested list in `android/`.** The library drops empty children only at the first level; one inside a mapped list makes the drawing fail, and the widget is see-through (10.0.0). `apps/web/tests/unit/android-widget.test.ts` draws every widget with the library's own code.
- Never put more in a widget than the person chose to see; sign-out wipes them.
- `expo-background-task` / `expo-task-manager` are here only for the iOS refresh: WidgetKit gives a widget no way to use the network through `expo-widgets`.
- Pictures in Android's picker: `node scripts/widget-previews.mjs` after changing the look or the colours; commit the PNGs.
