import { describe, expect, it } from "vitest";
import { readDraft } from "../../src/server/services/ai/prompts/adminMessage";

describe("readDraft", () => {
  it("reads the title and text, also inside a code fence", () => {
    expect(readDraft('```json\n{"title":" Hi ","body":"There"}\n```')).toEqual({ title: "Hi", body: "There" });
  });
  it("refuses a reply without both", () => {
    expect(readDraft("Sure, here you go")).toBeNull();
    expect(readDraft('{"title":"Hi","body":""}')).toBeNull();
  });
});
