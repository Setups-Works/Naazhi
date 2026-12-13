import { describe, expect, it } from "vitest";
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
  hours: { tasks: 8, journal: 21 },
  days: 3,
  leadMinutes: 15,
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
    const at = (remind_time: string) => planReminders({ ...base, leadMinutes: 10, tasks: [task("Call", "2026-11-10", { remind_time })] }).filter((x) => x.title === "Call");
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
});
