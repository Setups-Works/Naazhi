import { describe, expect, it } from "vitest";
import { RESOURCES } from "../../src/lib/api/resources";

const def = (key: string) => RESOURCES.find((r) => r.key === key)!;

/** A PATCH changes only what it names. Zod 4 fills `.default()` values in even under `.partial()`, which once blanked the text. */
describe("REST partial updates", () => {
  it.each([
    ["notes", { pinned: true }],
    ["notes", { sort_order: 3 }],
    ["notes", { title: "Only the title" }],
    ["tasks", { done: true, done_at: null }],
    ["tasks", { due_date: "2026-12-25" }],
    ["journal", { body: "Only the text" }],
  ])("%s keeps exactly the fields it was sent", (key, change) => {
    expect(def(key).update.parse(change)).toEqual(change);
  });

  it("still fills the text in on create", () => {
    expect(def("notes").create.parse({})).toEqual({ title: "", body: "" });
    expect(def("tasks").create.parse({ title: "Buy milk" })).toEqual({ title: "Buy milk", description: "" });
  });
});
