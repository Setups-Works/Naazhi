import { describe, expect, it } from "vitest";
import { dayRows, daysAhead, eventDays, lateTasks, type DayEvent, type DayTask } from "./homeDay";

const today = "2026-12-26";
const now = new Date(2026, 11, 26, 12);
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString();
const event = (id: string, change: Partial<DayEvent> = {}): DayEvent => ({ id, title: id, start_at: at(26, 11), end_at: at(26, 11, 30), all_day: false, ...change });
const task = (id: string, change: Partial<DayTask> = {}): DayTask => ({ id, title: id, due_date: today, done: false, ...change });

describe("Home's day", () => {
  it("puts the whole day first, then what has a time, then the rest with finished to-dos last", () => {
    const events = [event("lunch", { start_at: at(26, 13), end_at: at(26, 14) }), event("review"), event("holiday", { all_day: true, start_at: at(26, 0), end_at: at(27, 0) })];
    const tasks = [task("finished", { done: true }), task("open"), task("timed", { remind_time: "12:15:00" })];
    expect(dayRows(events, tasks, today, now).map((r) => r.id)).toEqual(["holiday", "review", "timed", "lunch", "open", "finished"]);
  });
  it("marks what is over, and leaves out other days, cancelled and archived", () => {
    const rows = dayRows([event("past"), event("other", { start_at: at(27, 9), end_at: at(27, 10) })], [task("no", { cancelled: true }), task("old", { archived: true }), task("yes")], today, now);
    expect(rows.map((r) => [r.id, r.over])).toEqual([["past", true], ["yes", false]]);
  });
  it("shows an event from the day before without a start time", () => {
    expect(dayRows([event("trip", { start_at: at(25, 20), end_at: at(26, 18) })], [], today, now)[0]).toMatchObject({ at: null, over: false });
  });
  it("does not count midnight as another day", () => {
    expect(eventDays({ start_at: at(26, 22), end_at: at(27, 0) })).toEqual([today]);
  });
  it("lists open to-dos from before today, oldest first", () => {
    expect(lateTasks([task("b", { due_date: "2026-12-25" }), task("a", { due_date: "2026-12-20" }), task("done", { due_date: "2026-12-20", done: true }), task("now"), task("none", { due_date: null })], today).map((t) => t.id)).toEqual(["a", "b"]);
  });
  it("counts seven days across the end of a month, without finished to-dos", () => {
    const days = daysAhead([event("e")], [task("t"), task("d", { done: true }), task("jan", { due_date: "2027-01-01" })], today);
    expect(days.map((d) => d.count)).toEqual([2, 0, 0, 0, 0, 0, 1]);
    expect(days.at(-1)!.date).toBe("2027-01-01");
  });
});
