/** What the phone's home-screen widgets and the widgets in Workspace have in common. How they look is in `customWidgets.ts` and `homeWidgets.ts`. */
export const WIDGET_LIMITS = {
  /** Characters of a journal entry a widget keeps. */
  latestChars: 220,
  /** Entries and days looked at when working out the writing streak. */
  streakLookbackDays: 400,
} as const;

/** The home-screen widgets, by the name the platforms register them under (apps/mobile/app.json). `mine` shows one the person made. */
export const WIDGET_NAMES = { mine: "MyWidget", tasks: "TasksWidget", quick: "QuickWidget", health: "HealthWidget", journal: "JournalWidget" } as const;

/** The app's own address scheme: a tap on a widget opens `naazhi://` + the path of a screen. */
export const WIDGET_SCHEME = "naazhi://";

/** Days in a row, ending today (or yesterday, if nothing is written yet today), that have at least one entry. */
export function journalStreak(entryDates: string[], today: string): number {
  const days = new Set(entryDates);
  const back = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    const t = new Date(Date.UTC(y!, m! - 1, d! - 1));
    return t.toISOString().slice(0, 10);
  };
  let cursor = days.has(today) ? today : back(today);
  let n = 0;
  while (n < WIDGET_LIMITS.streakLookbackDays && days.has(cursor)) {
    n++;
    cursor = back(cursor);
  }
  return n;
}

/** The text a widget shows for an entry: one line of plain text, cut to fit. */
export function widgetText(body: string, max: number = WIDGET_LIMITS.latestChars): string {
  const flat = body
    .replace(/[#>*_`~[\]()-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}
