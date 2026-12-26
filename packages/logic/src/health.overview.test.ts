import type { HealthDay } from "@untitled/types";
import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { healthOverview, homeHealth } from "./health";

const TODAY = "2026-10-21";
const day = (d: string, over: Partial<HealthDay> = {}): HealthDay => ({ day: d, steps: null, distance_m: null, active_kcal: null, resting_hr: null, hr_min: null, hr_max: null, sleep_minutes: null, source: "healthkit", synced_at: "", ...over });
const week = Array.from({ length: 8 }, (_, i) => day(addDays(TODAY, -i), { steps: i ? 8000 : 2000, sleep_minutes: i === 1 ? 360 : 420, resting_hr: 60 }));

describe("health overview", () => {
  it("does not call today's unfinished steps less than usual, but does compare a finished day", () => {
    expect(healthOverview(week, TODAY, TODAY).cards[0]!.note).toBe("Usually 8,000 a day");
    const y = healthOverview(week, addDays(TODAY, -1), TODAY);
    expect(y.cards.find((c) => c.metric === "sleep")!.note).toBe("1h 00m less than usual");
    expect(y.cards.find((c) => c.metric === "resting")!.note).toBe("About your usual");
    expect(y.insight).toBe("2,000 steps short of the goal. You slept 1h 00m less than usual.");
  });
  it("keeps the strip on this week while a day in it is picked, and moves it for an older day", () => {
    expect(healthOverview(week, addDays(TODAY, -6), TODAY).strip.at(-1)!.day).toBe(TODAY);
    expect(healthOverview(week, addDays(TODAY, -7), TODAY).strip.at(-1)!.day).toBe(addDays(TODAY, -7));
  });
  it("says so when nothing was recorded", () => {
    const o = healthOverview([], TODAY, TODAY);
    expect(o.insight).toBe("Nothing recorded yet today.");
    expect(o.cards.every((c) => c.value === null && c.note === "Not recorded")).toBe(true);
    expect(o.rings.map((r) => r.fraction)).toEqual([0, 0]);
  });
  it("names the day Home shows, newest first whatever the order", () => {
    expect(homeHealth([...week].reverse(), TODAY)!.when).toBe("today");
    expect(homeHealth([day(addDays(TODAY, -9), { steps: 5 }), day(addDays(TODAY, -1), { steps: 9 }), day(TODAY)], TODAY)).toMatchObject({ when: "yesterday", day: { steps: 9 } });
    expect(homeHealth([day(TODAY)], TODAY)).toBeNull();
  });
});
