import { describe, expect, it } from "vitest";
import { journalStreak, widgetText } from "./widgets";

const today = "2026-10-21";

describe("widget words", () => {
  it("counts the writing streak, and keeps it alive until the day is over", () => {
    expect(journalStreak(["2026-10-21", "2026-10-20", "2026-10-19", "2026-10-17"], today)).toBe(3);
    expect(journalStreak(["2026-10-20", "2026-10-19"], today)).toBe(2); // nothing yet today: yesterday still counts
    expect(journalStreak(["2026-10-18"], today)).toBe(0);
    expect(journalStreak([], today)).toBe(0);
  });

  it("cuts text to one tidy line", () => {
    expect(widgetText("# Day\n\n**Went** far,\nfast")).toBe("Day Went far, fast");
    expect(widgetText("x".repeat(50), 10)).toHaveLength(10);
    expect(widgetText("x".repeat(50), 10).endsWith("…")).toBe(true);
  });
});
