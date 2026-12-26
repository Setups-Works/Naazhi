import { describe, expect, it } from "vitest";
import { settleBlocks } from "../../src/server/services/ai/chat";

const block = (o: object) => `<create-item>${JSON.stringify(o)}</create-item>`;
const bodyOf = (text: string) => {
  const m = /<create-item>([\s\S]*?)<\/create-item>/.exec(text);
  return m ? (JSON.parse(m[1]) as { kind: string; title: string; body?: string }) : null;
};

describe("settleBlocks (tidying the assistant's draft blocks)", () => {
  const code = "```python\ndef reverse(s):\n    return s[::-1]\n```";

  it("fills {{reply}} with what the assistant wrote in this reply", () => {
    const text = `Here is a poem.\nRoses are red\nViolets are blue\n${block({ kind: "note", title: "Poem", body: "{{reply}}" })}`;
    const b = bodyOf(settleBlocks(text, ""));
    expect(b?.body).toContain("Roses are red");
    expect(b?.body).not.toContain("create-item");
  });

  it("uses the earlier answer for a follow-up that only confirms, whichever placeholder was used", () => {
    const earlier = `Here is the function:\n${code}\nIt reverses a string by slicing.`;
    for (const placeholder of ["{{previous}}", "{{reply}}"]) {
      const reply = `Done, it's a draft.\n${block({ kind: "note", title: "Reverse", body: placeholder })}`;
      expect(bodyOf(settleBlocks(reply, earlier))?.body).toContain("def reverse");
    }
  });

  it("keeps real new content instead of the earlier answer", () => {
    const earlier = "x".repeat(2000);
    const reply = `Autumn\nLeaves fall\nSoftly down\nSilent ground\nMore lines here to make it clearly content, not a confirmation, ok\n${block({ kind: "note", title: "Poem", body: "{{reply}}" })}`;
    expect(bodyOf(settleBlocks(reply, earlier))?.body).toContain("Leaves fall");
  });

  it("rescues a note block whose JSON broke (code copied into the body)", () => {
    const earlier = `Here is the page:\n${code}\nUse it as a starting point.`;
    const broken = `Saved as a draft.\n<create-item>{"kind":"note","title":"Login page","body":"<form action="x">oops "quotes" and\nnewlines</create-item>`;
    const b = bodyOf(settleBlocks(broken, earlier));
    expect(b?.title).toBe("Login page");
    expect(b?.body).toContain("def reverse");
  });

  it("rescues a block that was never closed because the answer ran out of room", () => {
    const earlier = `Here you go:\n${code}\nDone.`;
    const open = `Okay.\n<create-item>{"kind":"note","title":"Reverse function","body":"def reverse(s): retu`;
    const out = settleBlocks(open, earlier);
    expect(bodyOf(out)?.title).toBe("Reverse function");
    expect(out.match(/<create-item>/g)).toHaveLength(1);
  });

  it("drops a broken block that isn't a note", () => {
    expect(settleBlocks('Sure.\n<create-item>{"kind":"task","title":"x"</create-item>', "")).not.toContain("create-item");
  });

  it("leaves a valid block alone", () => {
    const valid = block({ kind: "task", ref: "t1", title: "Call Sam", description: "", due_date: "2026-10-09" });
    expect(settleBlocks(`Here.\n${valid}`, "earlier")).toContain(valid);
  });

  it("keeps a long account word for word when the journal draft asks for the person's message", () => {
    const story = `${"Today was long. ".repeat(120)}\nI said "yes" to Sam.`;
    const reply = `What a day.\n${block({ kind: "journal", body: "{{message}}", entry_date: "2026-12-25" })}`;
    const out = JSON.parse(/<create-item>([\s\S]*?)<\/create-item>/.exec(settleBlocks(reply, "", story))![1]) as { body: string };
    expect(out.body).toBe(story.trim());
    expect(settleBlocks(reply, "")).not.toContain("{{message}}");
  });

  it("works out the date of a weekday itself (2026-12-25 is a Friday)", () => {
    const said = "Run every Tuesday, Wed and Friday. Drive Dad on 5 January at 4pm. I sat in the sun.";
    const due = (o: object) => (JSON.parse(/<create-item>([\s\S]*?)<\/create-item>/.exec(settleBlocks(`Ok.\n${block(o)}`, "", said, "2026-12-25"))![1]) as { due_date?: string; items?: { due_date: string }[] });
    const task = { kind: "task", title: "Run", description: "" };
    expect(due({ ...task, due_date: "2026-12-28", weekday: "tue" }).due_date).toBe("2026-12-29");
    expect(due({ ...task, due_date: "2026-12-25", weekday: "fri" }).due_date).toBe("2027-01-01");
    expect(due({ ...task, due_date: "2027-01-08", weekday: "Friday" }).due_date).toBe("2027-01-08");
    expect(due({ ...task, due_date: "2026-12-30", weekday: "someday" }).due_date).toBe("2026-12-30");
    // A weekday the model made up never moves a date: not one nobody said, and not against a day they gave.
    expect(due({ ...task, due_date: "2027-01-05", weekday: "thu" }).due_date).toBe("2027-01-05");
    expect(due({ ...task, due_date: "2027-01-05", weekday: "fri" }).due_date).toBe("2027-01-05");
    expect(due({ ...task, due_date: "2026-12-26", weekday: "sun" }).due_date).toBe("2026-12-26");
    expect(due({ kind: "tasks", title: "Runs", items: [{ title: "Run", weekday: "wed" }] }).items![0].due_date).toBe("2026-12-30");
  });

  it("fills the placeholders in an email or chat message draft too, not only in notes", () => {
    const earlier = "Here are the iPhone 15 vs 16 notes:\n- Camera\n- Battery\n- Price and more words to make this long enough to count as content";
    const mail = `Here is the draft.\n${block({ kind: "zoho_mail", to: "a@b.com", subject: "Notes", body: "{{previous}}" })}`;
    const out = JSON.parse(/<create-item>([\s\S]*?)<\/create-item>/.exec(settleBlocks(mail, earlier))![1]) as { body: string };
    expect(out.body).toContain("Camera");
    expect(out.body).not.toContain("{{");
    const cliq = `Posting.\n${block({ kind: "zoho_cliq", channel: "general", text: "{{previous}}" })}`;
    const c = JSON.parse(/<create-item>([\s\S]*?)<\/create-item>/.exec(settleBlocks(cliq, earlier))![1]) as { text: string };
    expect(c.text).toContain("Battery");
  });

  it("never lets the assistant mark its own draft as saved", () => {
    const text = `Done.<created-item>${JSON.stringify({ kind: "note", path: "/x", action: { kind: "note", title: "T", body: "B" } })}</created-item>`;
    expect(settleBlocks(text, "")).toBe(`Done.${block({ kind: "note", title: "T", body: "B" })}`);
  });

  describe("emails", () => {
    const body = "Hi Anita,\n\nI would like to request a day of leave on 5 January 2027 for personal reasons.\n\nBest regards,\n[Your Name]";
    const draft = (b: string) => block({ kind: "email_draft", to: "", subject: "Leave on 5 January", body: b });
    it("takes the subject line and an unfilled name out of the email", () => {
      expect(bodyOf(settleBlocks(`Here it is.\n${draft(`Subject: Leave on 5 January\n\n${body}`)}`, ""))?.body).toBe(body.replace("\n[Your Name]", ""));
      // “Note: bring your ID” is part of the email, not its subject.
      expect(bodyOf(settleBlocks(`Here it is.\n${draft("Note: bring your ID\nThanks")}`, ""))?.body).toBe("Note: bring your ID\nThanks");
    });
    it("shows the email once, on its card", () => {
      const reply = `Here’s an email for Anita:\n\n---\n\n**Subject: Leave on 5 January**\n\n${body.replace("5 January 2027", "**5 January 2027**")}\n\n---\n${draft(body)}`;
      const out = settleBlocks(reply, "");
      expect(out.slice(0, out.indexOf("<create-item>"))).toBe("Here’s an email for Anita:\n");
      expect(bodyOf(out)?.body).toContain("Hi Anita");
    });
    it("leaves a reply that doesn't repeat it, or would be left empty, as it was", () => {
      expect(settleBlocks(`Sent this way it sounds warmer.\n${draft("Hi")}`, "")).toBe(`Sent this way it sounds warmer.\n${draft("Hi")}`);
      expect(settleBlocks(`${body}\n${draft(body)}`, "")).toContain("I would like to request a day of leave on 5 January 2027 for personal reasons.\n\nBest");
    });
  });

  it("changes a draft that isn't saved yet by writing it again, and a saved one by changing it", () => {
    const task = { kind: "task", title: "Buy milk", description: "", due_date: null };
    const change = { kind: "edit_item", target: "task", match: "buy milk", due_date: "2026-12-27" };
    expect(bodyOf(settleBlocks(`Sure.\n${block(change)}`, `Ok.\n${block(task)}`))).toEqual({ ...task, due_date: "2026-12-27" });
    const saved = `Ok.\n<created-item>${JSON.stringify({ kind: "task", path: "/x", action: task })}</created-item>`;
    expect(bodyOf(settleBlocks(`Sure.\n${block(change)}`, saved))?.kind).toBe("edit_item");
    expect(bodyOf(settleBlocks(`Sure.\n${block({ ...change, match: "milk" })}`, ""))?.kind).toBe("edit_item");
  });

  it("keeps a good draft that has a stray character after it", () => {
    const task = { kind: "task", title: "Buy milk", description: "", due_date: null };
    expect(bodyOf(settleBlocks(`Ok.\n<create-item>${JSON.stringify(task)}"</create-item>`, ""))).toEqual(task);
  });
});
