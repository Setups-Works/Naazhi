import { WIDGET_NAMES, WIDGET_SCHEME } from "@untitled/logic";
import { WIDGET_PARTS, type WidgetFeed } from "@untitled/logic/customWidgets";
import { HOME_WIDGET_TEXT, homeMoments, homePages, iosRooms, ownWidgets } from "@untitled/logic/homeWidgets";
import { Dimensions } from "react-native";

import { widgetWords, type HomeData, type Taps } from "../store";
import { widgetLooks } from "../theme";
import { IOS_WIDGETS, type HomeWidgetData } from "./HomeWidget";

/** Hands every widget its coming moments (a meeting ends, a day begins), so it stays right without the app. */
export async function updateIosWidgets(home: HomeData) {
  const words = await widgetWords();
  const now = new Date();
  const { height, width } = Dimensions.get("screen");
  const rooms = iosRooms(Math.max(height, width));
  const looks = widgetLooks();
  const feeds = home.feeds ?? [];
  const own = ownWidgets(feeds);
  const message = !home.signedIn ? HOME_WIDGET_TEXT.signIn : home.feeds === null ? HOME_WIDGET_TEXT.loading : HOME_WIDGET_TEXT.none;

  const sizes = (f: WidgetFeed, at: Date) => ({
    small: homePages(f, at, words, { room: rooms.small, narrow: true }),
    medium: homePages(f, at, words, { room: rooms.medium, narrow: false }),
    large: homePages(f, at, words, { room: rooms.large, narrow: false }),
  });
  for (const { name, widget } of IOS_WIDGETS) {
    const shown = name === WIDGET_NAMES.mine ? own : feeds.filter((f) => f.id === name);
    widget.updateTimeline(
      homeMoments(shown, now).map((date) => {
        const data: HomeWidgetData = { looks, parts: WIDGET_PARTS, scheme: WIDGET_SCHEME, message, first: shown[0]?.id ?? "", faces: Object.fromEntries(shown.map((f) => [f.id, sizes(f, date)])) };
        return { date, props: { data: JSON.stringify(data), ticked: home.ticked, moved: home.moved, page: 0 } };
      }),
    );
    if (name === WIDGET_NAMES.mine) widget.setConfigurationParameterEnum("widget", [{ name: "First widget", value: "first" }, ...own.map((f) => ({ name: f.title, value: f.id }))]);
  }
}

/** What was tapped on any widget, at any moment of its timeline. */
export async function readIosTaps(): Promise<Taps> {
  const all = await Promise.all(IOS_WIDGETS.map(({ widget }) => widget.getTimeline().catch(() => [])));
  const props = all.flat().map((e) => e.props);
  return { ticked: [...new Set(props.flatMap((p) => p.ticked ?? []))], moved: Object.assign({}, ...props.map((p) => p.moved ?? {})) as Taps["moved"] };
}
