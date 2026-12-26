import { describe, expect, it } from "vitest";
import { chatFamilies, subChatTitle } from "./subChats";

const chat = (id: string, day: number, parent_id: string | null = null, pinned = false) => ({ id, updated_at: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`, parent_id, pinned });
const shape = (list: ReturnType<typeof chat>[]) => chatFamilies(list).map((f) => f.rows.map((r) => (r.sub ? `>${r.chat.id}` : r.chat.id)).join(" "));

describe("chatFamilies", () => {
  it("puts sub chats under their main chat, which moves up with them", () => {
    expect(shape([chat("other", 20), chat("main", 10), chat("old", 11, "main"), chat("new", 25, "main")])).toEqual(["main >new >old", "other"]);
  });
  it("keeps a sub chat of a sub chat with the same main chat", () => {
    expect(shape([chat("a", 1), chat("b", 2, "a"), chat("c", 3, "b")])).toEqual(["a >c >b"]);
  });
  it("lets a sub chat stand alone when its main chat isn't in the list, or when it is pinned", () => {
    expect(shape([chat("b", 2, "gone"), chat("a", 1), chat("p", 3, "a", true)])).toEqual(["p", "b", "a"]);
  });
  it("never loses a chat, even if two pointed at each other", () => {
    expect(chatFamilies([chat("a", 1, "b"), chat("b", 2, "a")]).flatMap((f) => f.rows)).toHaveLength(2);
  });
  it("names a sub chat after its main chat, once", () => {
    expect(subChatTitle(subChatTitle("Goa trip"))).toBe("Goa trip (sub chat)");
  });
});
