import { describe, expect, it } from "vitest";
import { draftSummary, itemPath, markCreated, needsOwnButton, parseChatAction, parseChatActions, stripRefs, applyDraftEdit, isPreparing, mailtoLink, needsAddress, takeFollowUps } from "../../src/lib/chat-actions";

const journal = { kind: "journal", body: "I met her.", entry_date: "2026-08-07" };
const task = { kind: "task", title: "Buy a rose", description: "", due_date: "2026-08-07" };
const note = { kind: "note", title: "Buy a watch", body: "For her, later." };
const block = (o: unknown) => `<create-item>${JSON.stringify(o)}</create-item>`;
const reply = `Here is what I prepared. These are drafts for review.\n\n${block(journal)}\n${block(task)}\n${block(note)}`;

describe("parseChatActions", () => {
  it("returns the visible text and every draft, in order", () => {
    const r = parseChatActions(reply);
    expect(r.body).toBe("Here is what I prepared. These are drafts for review.");
    expect(r.proposals.map((p) => p.action.kind)).toEqual(["journal", "task", "note"]);
    expect(r.proposals.map((p) => p.index)).toEqual([0, 1, 2]);
    expect(r.proposals.every((p) => p.created === null)).toBe(true);
  });

  it("returns plain text untouched, with no drafts", () => {
    expect(parseChatActions("Just an answer.")).toEqual({ body: "Just an answer.", proposals: [], shows: [], sources: [] });
  });

  it("drops invalid JSON and invalid drafts without showing the markup", () => {
    const r = parseChatActions(
      `Text\n<create-item>{not json}</create-item>\n${block({ kind: "task", title: "", description: "", due_date: null })}\n${block({ kind: "note", title: "ok", body: "" })}`,
    );
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0].action).toMatchObject({ kind: "note", title: "ok" });
    expect(r.body).toBe("Text");
  });

  it("rejects malformed dates and unknown kinds", () => {
    expect(parseChatActions(block({ kind: "task", title: "x", description: "", due_date: "tomorrow" })).proposals).toHaveLength(0);
    expect(parseChatActions(block({ kind: "email", to: "a@b.co" })).proposals).toHaveLength(0);
  });

  it("keeps at most twelve drafts", () => {
    const many = Array.from({ length: 15 }, (_, i) => block({ kind: "note", title: `n${i}`, body: "" })).join("\n");
    expect(parseChatActions(many).proposals).toHaveLength(12);
  });

  it("hides a draft that was cut off mid-block", () => {
    const r = parseChatActions(`Done.\n${block(note)}\n<create-item>{"kind":"task","ti`);
    expect(r.body).toBe("Done.");
    expect(r.proposals).toHaveLength(1);
  });
});

describe("untidy model output", () => {
  it("hides a link marker closed with one bracket, and a divider left above the drafts", () => {
    expect(stripRefs("Call [[the bank|t1]] about [[an idea|n2].")).toBe("Call the bank about an idea.");
    expect(parseChatActions(`Sounds like a good day.\n\n---\n${block(note)}`).body).toBe("Sounds like a good day.");
  });
});

describe("list drafts", () => {
  const list = {
    kind: "tasks",
    title: "Birthdays",
    items: [
      { title: "Priya’s birthday", due_date: "2026-03-14", recurrence: "yearly" },
      { title: "Arun’s birthday", due_date: "2026-02-30", recurrence: "every year" },
    ],
  };

  it("holds many to-dos, and keeps one whose date or repeat makes no sense", () => {
    const [p] = parseChatActions(`Here you go.\n${block(list)}`).proposals;
    expect(p.action).toMatchObject({ kind: "tasks", items: [{ due_date: "2026-03-14", recurrence: "yearly" }, { title: "Arun’s birthday", due_date: null, recurrence: null }] });
  });

  it("counts what will be created, leaving out unticked to-dos", () => {
    const r = parseChatActions([block(journal), block(note), block(task), block(list)].join("\n"));
    expect(draftSummary(r.proposals)).toBe("1 journal entry · 1 note · 3 to-dos");
    expect(draftSummary(r.proposals, { 3: [0] })).toBe("1 journal entry · 1 note · 2 to-dos");
  });

  it("never lets “Create all” change, delete or send anything", () => {
    expect((["edit_item", "delete_item", "gmail_send", "gcal_event", "zoho_mail"] as const).every(needsOwnButton)).toBe(true);
    expect((["journal", "note", "task", "tasks", "feed"] as const).some(needsOwnButton)).toBe(false);
  });
});

describe("markCreated", () => {
  it("marks one draft as created and leaves the others pending", () => {
    const text = markCreated(reply, 1, { kind: "task", path: "/dashboard/todo?task=abc" }, task as never);
    const r = parseChatActions(text);
    expect(r.proposals.map((p) => Boolean(p.created))).toEqual([false, true, false]);
    expect(r.proposals[1].created).toEqual({ kind: "task", path: "/dashboard/todo?task=abc" });
    expect(r.proposals[1].action).toMatchObject({ title: "Buy a rose" });
    expect(r.body).toBe("Here is what I prepared. These are drafts for review.");
  });

  it("keeps working after every draft has been created", () => {
    let text = reply;
    for (const [i, p] of parseChatActions(reply).proposals.entries())
      text = markCreated(text, i, { kind: p.action.kind, path: `/p/${i}` }, p.action);
    const r = parseChatActions(text);
    expect(r.proposals.every((p) => p.created)).toBe(true);
    expect(parseChatAction(text).action).toBeNull();
  });

  it("is a no-op for an index that does not exist", () => {
    expect(markCreated(reply, 7, { kind: "note", path: "/x" }, note as never)).toBe(reply);
  });
});

describe("parseChatAction (first pending draft)", () => {
  it("returns the first draft that is not created yet", () => {
    const text = markCreated(reply, 0, { kind: "journal", path: "/j" }, journal as never);
    expect(parseChatAction(text).action).toMatchObject({ kind: "task" });
  });
});

describe("itemPath", () => {
  it("links to the saved item", () => {
    expect(itemPath("note", "a b")).toBe("/dashboard/notes?note=a%20b");
    expect(itemPath("task", "1")).toBe("/dashboard/todo?task=1");
    expect(itemPath("journal", "1", "2026-08-07")).toBe("/dashboard/journal?d=2026-08-07");
  });
});

describe("a draft the model wrote without its tags", () => {
  const bare = '{"kind":"task","ref":"A1","title":"Call the dentist","description":"","due_date":"2026-11-11"}';

  it("is turned into a draft card instead of showing raw JSON, even with an upper-case ref", () => {
    const r = parseChatActions(bare);
    expect(r.body).toBe("");
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]!.action).toMatchObject({ kind: "task", title: "Call the dentist", ref: "a1" });
  });

  it("works with text around it and inside a code fence", () => {
    const r = parseChatActions(`Here you go.\n\n\`\`\`json\n${bare}\n\`\`\``);
    expect(r.proposals).toHaveLength(1);
    expect(r.body).toBe("Here you go.");
  });

  it("can be marked created like a tagged draft", () => {
    const { action } = parseChatActions(bare).proposals[0]!;
    const out = markCreated(bare, 0, { kind: "task", path: "/dashboard/todo?task=1" }, action);
    expect(out).toContain("<created-item>");
    expect(parseChatActions(out).proposals[0]!.created?.path).toBe("/dashboard/todo?task=1");
  });

  it("leaves ordinary JSON in a code answer alone", () => {
    const code = 'Use this:\n\n```json\n{"kind":"banana","size":3}\n```';
    const r = parseChatActions(code);
    expect(r.proposals).toHaveLength(0);
    expect(r.body).toContain('"kind":"banana"');
  });
});

describe("the Reader in chat", () => {
  it("reads an rss show block and a feed draft, and drops a bad one", () => {
    const text = `Here.\n<show-item>{"kind":"rss","view":"starred"}</show-item><show-item>{"kind":"rss","view":"nope"}</show-item>\n<create-item>{"kind":"feed","title":"StackKit","url":"https://mystackkit.com"}</create-item>`;
    const r = parseChatActions(text);
    expect(r.shows).toEqual([{ kind: "rss", view: "starred" }]);
    expect(r.proposals.map((p) => p.action.kind)).toEqual(["feed"]);
    expect(itemPath("feed", "x")).toBe("/dashboard/workspace/reader");
  });

  it("keeps a topic query on an rss show block", () => {
    const r = parseChatActions(`Here.\n<show-item>{"kind":"rss","query":"smart glass"}</show-item>`);
    expect(r.shows).toEqual([{ kind: "rss", query: "smart glass" }]);
  });
});

describe("change and delete drafts", () => {
  const edit = '<create-item>{"kind":"edit_item","target":"task","match":"module 8","due_date":"2026-11-15"}</create-item>';

  it("reads an edit and a delete draft", () => {
    const { proposals } = parseChatActions(`Done.${edit}<create-item>{"kind":"delete_item","target":"note","match":"groceries"}</create-item>`);
    expect(proposals.map((p) => p.action.kind)).toEqual(["edit_item", "delete_item"]);
  });

  it("drops an edit that changes nothing, a journal change without a date, and fields that don't belong to the target", () => {
    const bad = [
      '{"kind":"edit_item","target":"task","match":"x"}',
      '{"kind":"edit_item","target":"journal","match":"yesterday","text":"hi"}',
      '{"kind":"delete_item","target":"journal","match":"my entry"}',
      '{"kind":"edit_item","target":"note","match":"x","due_date":"2026-11-15"}',
      '{"kind":"edit_item","target":"journal","match":"2026-11-14","done":true}',
    ];
    for (const b of bad) expect(parseChatActions(`<create-item>${b}</create-item>`).proposals).toHaveLength(0);
    expect(parseChatActions('<create-item>{"kind":"edit_item","target":"journal","match":"2026-11-14","text":"hi","append":true}</create-item>').proposals).toHaveLength(1);
  });

  it("marks a finished change so it can't be applied twice", () => {
    const text = `Ok.${edit}`;
    const p = parseChatActions(text).proposals[0]!;
    const done = markCreated(text, 0, { kind: "edit_item", id: "abc", path: "/dashboard/todo?task=abc" }, p.action);
    const again = parseChatActions(done).proposals[0]!;
    expect(again.created?.id).toBe("abc");
  });
});

describe("what comes with a reply but isn't part of it", () => {
  it("takes out the suggestions and the chat name, in any order", () => {
    expect(takeFollowUps('Hi.\n<follow-ups>["One","Two","One","x"]</follow-ups>\n<chat-title>“Trip to Goa.”</chat-title>')).toEqual({ text: "Hi.", followUps: ["One", "Two"], title: "Trip to Goa" });
    expect(takeFollowUps("Hi.<chat-title>A</chat-title><follow-ups>[]</follow-ups>")).toEqual({ text: "Hi.", followUps: [], title: "A" });
  });
  it("hides them while they are still arriving, and leaves ordinary text alone", () => {
    for (const partial of ["Hi.\n<fol", "Hi.<follow-ups>[\"On", "Hi.<chat-", "Hi.<chat-title>Tri"]) expect(takeFollowUps(partial).text).toBe("Hi.");
    expect(takeFollowUps("a < b and <b>bold</b>").text).toBe("a < b and <b>bold</b>");
    expect(takeFollowUps("Hi.<follow-ups>not json</follow-ups>")).toMatchObject({ text: "Hi.", followUps: [] });
  });
  it("knows when a card is on its way", () => {
    expect(isPreparing("Hello")).toBeNull();
    expect(isPreparing('Ok <create-item>{"kind"')).toBe("draft");
    expect(isPreparing('Ok <show-item>{"kind"')).toBe("show");
    expect(isPreparing('Ok <show-item>{"kind":"notes"}</show-item>')).toBeNull();
  });
});

describe("changing a draft on its card", () => {
  const mail = { kind: "gmail_send" as const, to: "", subject: "Hi", body: "Line" };
  it("only takes fields the card shows, and checks the result", () => {
    expect(applyDraftEdit(mail, { to: " ada@example.com ", kind: "note" })).toEqual({ ...mail, to: "ada@example.com" });
    expect(applyDraftEdit(mail, { to: "ada@" })).toBeNull();
    expect(needsAddress(mail)).toBe(true);
  });
  it("keeps a journal entry's links unless its text was changed", () => {
    const j = { kind: "journal" as const, body: "I must [[call Sam|t1]].", entry_date: "2026-12-25" };
    expect(applyDraftEdit(j, { entry_date: "2026-12-24", body: "I must call Sam." })).toEqual({ ...j, entry_date: "2026-12-24" });
  });
  it("drops an end time when the start is taken away", () => {
    const e = { kind: "gcal_event" as const, title: "Call", date: "2026-12-26", start_time: "10:00", end_time: "11:00" };
    expect(applyDraftEdit(e, { start_time: "" })).toMatchObject({ start_time: null, end_time: null });
  });
  it("opens a mail app with the text intact", () => {
    expect(mailtoLink({ to: "ada@example.com", subject: "A & B?", body: "One\nTwo" })).toBe("mailto:ada@example.com?subject=A%20%26%20B%3F&body=One%0D%0ATwo");
  });
});

describe("changes to many items", () => {
  it("needs words or a group, and a group only fits to-dos", () => {
    const n = (o: object) => parseChatActions(`x<create-item>${JSON.stringify(o)}</create-item>`).proposals.length;
    expect(n({ kind: "delete_item", target: "task", scope: "done", all: true })).toBe(1);
    expect(n({ kind: "delete_item", target: "task", all: true })).toBe(0);
    expect(n({ kind: "delete_item", target: "note", scope: "done", match: "x" })).toBe(0);
  });
});

describe("suggestions the model wrote slightly wrong", () => {
  it("still reads a list without its closing bracket", () => {
    expect(takeFollowUps('Done.\n<follow-ups>["Remind me","Say \\"hi\\" to Chen"</follow-ups>')).toMatchObject({ text: "Done.", followUps: ["Remind me", 'Say "hi" to Chen'] });
    expect(takeFollowUps("Done.\n<follow-ups>nothing</follow-ups>").followUps).toEqual([]);
  });
});
