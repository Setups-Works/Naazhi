import { describe, expect, it } from "vitest";
import { nextRun, validTimeZone, YOUDO_EXAMPLES, youDoWhen, zonedTime, type YouDoSchedule } from "./youdo";

const s = (o: Partial<YouDoSchedule>): YouDoSchedule => ({ repeat: "daily", weekday: null, month_day: null, time: "08:00", ...o });
const next = (o: Partial<YouDoSchedule>, tz: string, after: string) => new Date(nextRun(s(o), tz, Date.parse(after))).toISOString();

describe("when a YouDo runs next", () => {
  it("uses the person's own clock", () => {
    expect(next({}, "Asia/Kolkata", "2026-12-25T02:00:00Z")).toBe("2026-12-25T02:30:00.000Z");
    expect(next({}, "Asia/Kolkata", "2026-12-25T02:30:00Z")).toBe("2026-12-26T02:30:00.000Z");
    expect(next({}, "America/New_York", "2026-12-25T02:00:00Z")).toBe("2026-12-25T13:00:00.000Z");
  });
  it("skips the weekend", () => expect(next({ repeat: "weekdays" }, "UTC", "2026-12-25T09:00:00Z")).toBe("2026-12-28T08:00:00.000Z"));
  it("finds the weekday, also a week later", () => {
    expect(next({ repeat: "weekly", weekday: "fri", time: "17:00" }, "UTC", "2026-12-25T09:00:00Z")).toBe("2026-12-25T17:00:00.000Z");
    expect(next({ repeat: "weekly", weekday: "fri", time: "17:00" }, "UTC", "2026-12-25T17:00:00Z")).toBe("2027-01-01T17:00:00.000Z");
  });
  it("uses the last day of a shorter month", () => {
    expect(next({ repeat: "monthly", month_day: 31 }, "UTC", "2027-02-01T00:00:00Z")).toBe("2027-02-28T08:00:00.000Z");
    expect(next({ repeat: "monthly", month_day: 1 }, "UTC", "2026-12-25T00:00:00Z")).toBe("2027-01-01T08:00:00.000Z");
  });
  it("keeps the same clock time across a clock change", () => {
    expect(next({}, "Europe/Berlin", "2026-10-24T12:00:00Z")).toBe("2026-10-25T07:00:00.000Z");
    expect(next({}, "Europe/Berlin", "2026-03-28T12:00:00Z")).toBe("2026-03-29T06:00:00.000Z");
    // 2:30 doesn't exist that night: it runs an hour later instead of never.
    expect(new Date(zonedTime("2026-03-29", "02:30", "Europe/Berlin")).toISOString()).toMatch(/2026-03-29T0[01]:30/);
  });
});

describe("words", () => {
  it("says when", () => {
    expect(youDoWhen(YOUDO_EXAMPLES[1]!.draft)).toBe("Every Monday at 9:00 am");
    expect(youDoWhen(YOUDO_EXAMPLES[2]!.draft)).toBe("Every Friday at 5:00 pm");
    expect(youDoWhen({ ...YOUDO_EXAMPLES[0]!.draft, trigger: "email", mail_match: "invoice" })).toBe("When an email matches “invoice”");
  });
  it("falls back to UTC", () => {
    expect(validTimeZone("Mars/Base")).toBe("UTC");
    expect(validTimeZone("Asia/Kolkata")).toBe("Asia/Kolkata");
  });
});
