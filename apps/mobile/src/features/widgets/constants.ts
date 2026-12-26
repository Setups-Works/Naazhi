/** Fewest milliseconds between two syncs from foreground changes; widgets don't need fresher data than this, and it saves the network. */
export const SYNC_MIN_MS = 5 * 60 * 1000;
/** Leaving the app is when the home screen is looked at next, so what was just changed is brought over sooner. */
export const LEAVE_MIN_MS = 20 * 1000;

/** What the widgets draw, kept on the phone so Android's background renderer can draw without any network. */
export const WIDGET_STORE_KEY = "widgets:home:v2";
/** The time format the person chose, for when a widget is drawn with the app closed and its settings aren't loaded. */
export const CLOCK_KEY = "widgets:clock:v1";
/** Android: which of the person's widgets each placed "My widget" shows. */
export const PLACED_KEY = "widgets:placed:v1";
/** Android: how often "more" was tapped on each widget. */
export const PAGES_KEY = "widgets:pages:v1";
/** Android: the widget being added to the home screen right now, and since when. */
export const PENDING_KEY = "widgets:pending:v1";
export const PENDING_MS = 2 * 60 * 1000;

/** The background task that refreshes iOS widgets and saves what was ticked on them, and how often at most (minutes; iOS decides when). */
export const REFRESH_TASK = "naazhi-widgets-refresh";
export const REFRESH_MINUTES = 30;
