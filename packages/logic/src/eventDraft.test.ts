import { describe, expect, it } from "vitest";

import { draftToRow, eventDraftError, eventToDraft, moveEventStart, newDraft } from "./eventDraft";

describe("event draft", () => {
  it("starts as an hour, over midnight when it must", () => {
    expect(newDraft("2026-12-31", "23:30")).toMatchObject({ start_date: "2026-12-31", end_date: "2027-01-01", end_time: "00:30" });
  });
  it("survives being saved and opened again", () => {
    const d = { ...newDraft("2026-12-26", "14:15"), title: "Lunch", location: "Cafe", color: "mint" };
    expect(eventToDraft(draftToRow(d))).toEqual(d);
    expect(eventToDraft({ ...draftToRow(d), color: "pink" }).color).toBe("blue");
  });
  it("keeps its length when the start moves", () => {
    expect(moveEventStart(newDraft("2026-12-26", "09:00"), "2026-12-27", "23:30")).toMatchObject({ start_date: "2026-12-27", end_date: "2026-12-28", end_time: "00:30" });
    const days = { ...newDraft("2026-12-26"), all_day: true, end_date: "2026-12-28" };
    expect(moveEventStart(days, "2026-12-27", "09:00").end_date).toBe("2026-12-28");
    expect(moveEventStart(days, "2026-12-30", "09:00").end_date).toBe("2026-12-30");
  });
  it("says what is wrong", () => {
    const d = { ...newDraft("2026-12-26"), title: "x" };
    expect(eventDraftError(d)).toBe("");
    expect(eventDraftError({ ...d, title: " " })).toContain("title");
    expect(eventDraftError({ ...d, end_time: "08:00" })).toContain("end after");
    expect(eventDraftError({ ...d, all_day: true, end_date: "2026-12-25" })).toContain("last day");
  });
});
