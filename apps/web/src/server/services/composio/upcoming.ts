import "server-only";
import { googleApi } from "./api";
import { dayBefore, EVENTS_URL } from "./calendarImport";
import { arr, obj, str } from "./json";

/** A coming Google event with plain dates, for a widget. All-day: `start`/`end` are days, the last one included. */
export type UpcomingEvent = { id: string; title: string; location: string; start: string; end: string; all_day: boolean; url: string };

/** The next events of the person's main Google calendar that aren't over yet, soonest first. */
export async function upcomingGoogleEvents(userId: string, match: string, limit: number): Promise<UpcomingEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(limit),
    fields: "items(id,status,summary,location,start,end,htmlLink)",
    ...(match ? { q: match } : {}),
  });
  const data = await googleApi(userId, "googlecalendar", `${EVENTS_URL}?${params}`);
  return arr(data.items).flatMap((raw) => {
    const e = obj(raw);
    const from = obj(e.start);
    const to = obj(e.end);
    const all_day = Boolean(str(from.date));
    const start = all_day ? str(from.date) : str(from.dateTime);
    if (!str(e.id) || str(e.status) === "cancelled" || Number.isNaN(Date.parse(start))) return [];
    const end = all_day ? (str(to.date) ? dayBefore(str(to.date)) : start) : str(to.dateTime) || start;
    const link = str(e.htmlLink);
    return [{ id: str(e.id), title: str(e.summary).trim() || "(no title)", location: str(e.location), start, end: end < start && all_day ? start : end, all_day, url: link.startsWith("https://") ? link : "https://calendar.google.com/" }];
  });
}
