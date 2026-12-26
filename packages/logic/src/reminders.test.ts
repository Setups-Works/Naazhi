import { describe, expect, it } from "vitest";
import { cleanReminderSettings, DEFAULT_REMINDER_SETTINGS } from "./reminderSettings";
import { planReminders, type ReminderInput } from "./reminders";

const task = (title: string, due: string | null, over: Partial<{ done: boolean; remind_time: string | null; start_date: string | null }> = {}) => ({ title, due_date: due, done: false, cancelled: false, archived: false, ...over });
// 10 Nov 2026, 10:00 local: after the 8:00 to-do reminder, before the 21:00 journal one.
const now = new Date(2026, 10, 10, 10, 0, 0).getTime();
const base: ReminderInput = {
  now,
  tasks: [],
  entryDates: [],
  events: [],
  on: { tasks: true, journal: true, events: true },
  settings: { ...DEFAULT_REMINDER_SETTINGS, leadMinutes: 15 },
  days: 3,
  max: 50,
};

describe("planReminders", () => {
  it("skips times already past and counts overdue to-dos on every day", () => {
    const r = planReminders({ ...base, tasks: [task("Pay rent", "2026-11-09"), task("Call mum", "2026-11-11")] });
    const tasks = r.filter((x) => x.kind === "tasks");
    expect(tasks).toHaveLength(2); // today 8:00 has passed: the 11th and 12th remain
    expect(tasks[0]!.title).toBe("2 to-dos for today"); // Pay rent is overdue, Call mum is due the 11th
    expect(tasks[0]!.body).toBe("Pay rent, Call mum");
    expect(tasks[1]!.body).toBe("Pay rent, Call mum"); // both are still open (and overdue) on the 12th
  });

  it("reminds 10 minutes before and on the time, and only on the time when the earlier alert has passed", () => {
    const at = (remind_time: string) => planReminders({ ...base, settings: DEFAULT_REMINDER_SETTINGS, tasks: [task("Call", "2026-11-10", { remind_time })] }).filter((x) => x.title === "Call");
    expect(at("14:30").map((x) => x.at)).toEqual([new Date(2026, 10, 10, 14, 20).getTime(), new Date(2026, 10, 10, 14, 30).getTime()]);
    expect(at("14:30").map((x) => x.body)).toEqual(["Due in 10 minutes, at 2:30 PM", "Due now · 2:30 PM"]);
    expect(at("10:05").map((x) => x.body)).toEqual(["Due now · 10:05 AM"]);
  });

  it("reminds at the exact time set on a to-do, by name", () => {
    const r = planReminders({ ...base, tasks: [task("Call the bank", "2026-11-10", { remind_time: "14:30:00" })] });
    const own = r.filter((x) => x.title === "Call the bank").at(-1);
    expect(own?.at).toBe(new Date(2026, 10, 10, 14, 30).getTime());
    expect(own?.kind).toBe("tasks");
  });

  it("ignores a reminder time that has passed, is on a finished to-do, or has no single day", () => {
    const names = (tasks: ReturnType<typeof task>[]) => planReminders({ ...base, tasks }).filter((x) => x.title === "A");
    expect(names([task("A", "2026-11-10", { remind_time: "09:00" })])).toEqual([]); // 9:00 is before now (10:00)
    expect(names([task("A", "2026-11-11", { remind_time: "09:00", done: true })])).toEqual([]);
    expect(names([task("A", "2026-11-11", { remind_time: "09:00", start_date: "2026-11-10" })])).toEqual([]);
    expect(names([task("A", null, { remind_time: "09:00" })])).toEqual([]);
  });

  it("does not remind about finished to-dos", () => {
    expect(planReminders({ ...base, tasks: [task("Done", "2026-11-11", { done: true })] }).filter((x) => x.kind === "tasks")).toEqual([]);
  });

  it("skips tonight's journal reminder once an entry exists and mentions the streak otherwise", () => {
    const written = planReminders({ ...base, entryDates: ["2026-11-10"] }).filter((x) => x.kind === "journal");
    expect(written).toHaveLength(2);
    const streak = planReminders({ ...base, entryDates: ["2026-11-09", "2026-11-08"] }).filter((x) => x.kind === "journal");
    expect(streak[0]!.body).toBe("Keep your 2-day streak going.");
  });

  it("reminds before an event starts and ignores past ones", () => {
    const events = [
      { id: "a", title: "Dentist", start_at: new Date(2026, 10, 10, 15, 0).toISOString(), all_day: false },
      { id: "b", title: "Old", start_at: new Date(2026, 10, 10, 9, 0).toISOString(), all_day: false },
    ];
    const r = planReminders({ ...base, events }).filter((x) => x.kind === "event");
    expect(r.map((x) => x.at)).toEqual([new Date(2026, 10, 10, 14, 45).getTime(), new Date(2026, 10, 10, 15, 0).getTime()]);
  });

  it("respects the switches and the maximum", () => {
    expect(planReminders({ ...base, on: { tasks: false, journal: false, events: false } })).toEqual([]);
    expect(planReminders({ ...base, days: 7, max: 2 })).toHaveLength(2);
  });

  const plan = (settings: object, over: Partial<ReminderInput> = {}) => planReminders({ ...base, ...over, settings: cleanReminderSettings(settings) });
  const at = (day: number, h: number, m = 0) => new Date(2026, 10, day, h, m).getTime();

  it("uses the chosen times and early alert", () => {
    const r = plan({ summaryTime: "06:45", journalTime: "22:15", leadMinutes: 60 }, { tasks: [task("Flight", "2026-11-11", { remind_time: "14:00" })] });
    expect(r.filter((x) => x.kind === "journal")[0]!.at).toBe(at(10, 22, 15));
    expect(r.find((x) => x.title === "1 to-do for today")!.at).toBe(at(11, 6, 45));
    expect(r.filter((x) => x.title === "Flight").map((x) => [x.at, x.body])).toEqual([[at(11, 13), "Due in 1 hour, at 2:00 PM"], [at(11, 14), "Due now · 2:00 PM"]]);
    expect(plan({ leadMinutes: 0 }, { tasks: [task("Flight", "2026-11-11", { remind_time: "14:00" })] }).filter((x) => x.title === "Flight")).toHaveLength(1);
  });

  it("keeps quiet hours over midnight, except for a to-do with a set time", () => {
    const events = [{ id: "e", title: "Late call", start_at: new Date(2026, 10, 10, 23, 0).toISOString(), all_day: false }];
    const r = plan({ quiet: true, quietFrom: "20:00", quietTo: "09:00" }, { events, tasks: [task("Pill", "2026-11-10", { remind_time: "23:30" })] });
    expect(new Set(r.map((x) => x.title))).toEqual(new Set(["Pill"]));
  });

  it("adds the evening check and the weekly review only when they are on", () => {
    const tasks = [task("Report", "2026-11-10"), task("Dentist", "2026-11-17")];
    expect(plan({}, { tasks }).some((x) => x.title.includes("still open") || x.title === "Plan your week")).toBe(false);
    const r = plan({ evening: true, weekly: true }, { tasks, days: 7 });
    expect(r.find((x) => x.title === "1 to-do still open today")!.at).toBe(at(10, 18));
    const week = r.find((x) => x.title === "Plan your week")!; // 15 Nov 2026 is a Sunday
    expect([week.at, week.body]).toEqual([at(15, 17), "1 to-do is due: Dentist"]);
  });

  it("names the to-do on a timed reminder and leaves sub-tasks out of the counts", () => {
    const r = plan({}, { tasks: [{ ...task("Trip", "2026-11-11", { remind_time: "14:00" }), id: "t1" }, { ...task("Pack", "2026-11-11"), id: "t2", parent_id: "t1" }] });
    expect(r.filter((x) => x.urgent).every((x) => x.taskId === "t1")).toBe(true);
    expect(r.some((x) => x.title === "1 to-do for today")).toBe(true);
  });

  it("falls back to the defaults for anything malformed", () => {
    expect(cleanReminderSettings({ summaryTime: "25:00", leadMinutes: 7, quiet: "yes" })).toEqual(DEFAULT_REMINDER_SETTINGS);
  });
});
