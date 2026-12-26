import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseChatActions } from "../../src/lib/chat-actions";
import { pool, withUser } from "../../src/server/db/pool";
import { createChatItems, listChatTargets } from "../../src/server/services/ai/actions";

/** Saving what the assistant drafted, against the real PostgreSQL with Row-Level Security. Run with `corepack pnpm test:db`. */
const run = Date.now().toString(36);
const today = "2026-12-25";
const user = { a: "", b: "" };
const block = (o: unknown) => `<create-item>${JSON.stringify(o)}</create-item>`;

beforeAll(async () => {
  for (const tag of ["a", "b"] as const) {
    const { rows } = await pool().query<{ id: string }>("insert into auth.users (name, email) values ($1, $2) returning id", [
      `draft ${tag}`,
      `draft-${tag}-${run}@example.test`,
    ]);
    user[tag] = rows[0].id;
  }
});
afterAll(async () => {
  await pool().query("delete from auth.users where id = any($1)", [[user.a, user.b]]);
  await pool().end();
});

/** An assistant message holding these drafts, in a new chat of person A. */
async function message(...drafts: unknown[]): Promise<string> {
  return withUser(user.a, async (c) => {
    const chat = (await c.query<{ id: string }>("insert into public.chats (title) values ('drafts') returning id")).rows[0].id;
    const body = `Here you go.\n${drafts.map(block).join("\n")}`;
    return (await c.query<{ id: string }>("insert into public.chat_messages (chat_id, role, body) values ($1, 'assistant', $2) returning id", [chat, body])).rows[0].id;
  });
}
const bodyOf = async (id: string) => (await pool().query<{ body: string }>("select body from public.chat_messages where id = $1", [id])).rows[0].body;
const tasksOf = async () =>
  (await pool().query<{ id: string; title: string; due: string | null; recurrence: string | null }>("select id, title, due_date::text as due, recurrence from public.tasks where user_id = $1 order by due_date nulls last, title", [user.a])).rows;

describe("saving chat drafts", () => {
  it("adds a list of birthdays in one go, without the unticked ones, on their next date, and only once", async () => {
    const id = await message({
      kind: "tasks",
      title: "Birthdays",
      items: [
        { title: "Priya", due_date: "1990-03-14", recurrence: "yearly" },
        { title: "Arun", due_date: "2026-12-30", recurrence: "yearly" },
        { title: "Not this one", due_date: "2026-05-01", recurrence: "yearly" },
        { title: "No date" },
      ],
    });
    expect(await createChatItems(user.a, id, 0, { items: { 0: [0, 1, 3] }, today })).toHaveLength(1);
    expect((await tasksOf()).map((t) => [t.title, t.due, t.recurrence])).toEqual([
      ["Arun", "2026-12-30", "yearly"],
      ["Priya", "2027-03-14", "yearly"],
      ["No date", null, null],
    ]);
    // Saved: the card now shows what was added, and pressing again adds nothing.
    expect(parseChatActions(await bodyOf(id)).proposals[0]).toMatchObject({ created: { kind: "tasks" }, action: { items: [{}, {}, {}] } });
    expect(await createChatItems(user.a, id, 0, { today })).toBeNull();
    expect(await tasksOf()).toHaveLength(3);
  });

  it("sorts a story into the journal, notes and to-dos with one press, linked together, and sends nothing", async () => {
    const id = await message(
      { kind: "journal", body: "Met Sam. I must [[send the plan|p1]] and [[book a room|p2]].", entry_date: today },
      { kind: "note", title: "Sam's idea", body: "Sell it as a kit." },
      { kind: "tasks", title: "After the meeting", items: [{ title: "Send the plan", due_date: "2026-12-26", ref: "p1" }, { title: "Book a room", ref: "p2" }] },
      { kind: "gmail_send", to: "sam@example.test", subject: "Plan", body: "Hello" },
    );
    const made = await createChatItems(user.a, id, "all", { today });
    expect(made?.map((m) => m.kind).sort()).toEqual(["journal", "note", "tasks"]);
    const plan = (await tasksOf()).find((t) => t.title === "Send the plan")!;
    const room = (await tasksOf()).find((t) => t.title === "Book a room")!;
    const { rows } = await pool().query<{ body: string }>("select body from public.journal_entries where user_id = $1", [user.a]);
    expect(rows[0].body).toContain(`[send the plan](/dashboard/todo?task=${plan.id}`);
    expect(rows[0].body).toContain(`[book a room](/dashboard/todo?task=${room.id}`);
    expect(parseChatActions(await bodyOf(id)).proposals.find((p) => p.action.kind === "gmail_send")?.created).toBeNull();
  });

  it("does nothing for a list with everything unticked, or for somebody else's message", async () => {
    const id = await message({ kind: "tasks", title: "x", items: [{ title: "secret" }] });
    expect(await createChatItems(user.a, id, "all", { items: { 0: [] }, today })).toBeNull();
    expect(await createChatItems(user.b, id, 0, { today })).toBeNull();
    expect((await tasksOf()).some((t) => t.title === "secret")).toBe(false);
  });

  const add = (title: string, due: string | null, extra = "") => withUser(user.a, async (c) => (await c.query<{ id: string }>(`insert into public.tasks (title, due_date${extra ? ", remind_time" : ""}) values ($1, $2${extra ? `, '${extra}'` : ""}) returning id`, [title, due])).rows[0].id);

  it("changes every ticked item of a group, and leaves the unticked and later ones alone", async () => {
    const [one, two, three] = [await add("Late one", "2026-12-20"), await add("Late two", "2026-12-21"), await add("Late three", "2026-12-22")];
    const later = await add("Later", "2027-01-20");
    const id = await message({ kind: "edit_item", target: "task", scope: "overdue", all: true, due_date: "2026-12-28" });
    const offered = (await listChatTargets(user.a, id, 0, today))!.map((t) => t.id);
    expect(offered).toEqual(expect.arrayContaining([one, two, three]));
    expect(offered).not.toContain(later);
    // "Later" is not on the card, so asking for it anyway changes nothing.
    const made = await createChatItems(user.a, id, 0, { targetIds: [one, two, later], today });
    expect(made?.[0]).toMatchObject({ kind: "edit_item", count: 2 });
    const due = Object.fromEntries((await tasksOf()).map((t) => [t.id, t.due]));
    expect([due[one], due[two], due[three], due[later]]).toEqual(["2026-12-28", "2026-12-28", "2026-12-22", "2027-01-20"]);
  });

  it("changes one item at a time unless the draft says all, and only the person's own", async () => {
    const [one, two] = [await add("Water plants A", null), await add("Water plants B", null)];
    const id = await message({ kind: "delete_item", target: "task", match: "water plants" });
    expect(await listChatTargets(user.b, id, 0, today)).toBeNull();
    await createChatItems(user.a, id, 0, { targetIds: [one, two], today });
    expect((await tasksOf()).filter((t) => t.title.startsWith("Water plants"))).toHaveLength(1);
  });

  it("offers the closest items when none has every word, but not for a change to many", async () => {
    const id = await add("Call the dentist", null);
    const near = await message({ kind: "edit_item", target: "task", match: "dentist appointment", done: true });
    expect((await listChatTargets(user.a, near, 0, today))!.map((t) => t.id)).toContain(id);
    const many = await message({ kind: "delete_item", target: "task", match: "dentist appointment", all: true });
    expect(await listChatTargets(user.a, many, 0, today)).toEqual([]);
  });

  it("takes the date off a to-do with a reminder, and gives a reminder without a date today's", async () => {
    const timed = await add("Timed thing", "2026-12-26", "09:00");
    const plain = await add("Plain thing", null);
    await createChatItems(user.a, await message({ kind: "edit_item", target: "task", match: "timed thing", due_date: null }), 0, { targetIds: [timed], today });
    await createChatItems(user.a, await message({ kind: "edit_item", target: "task", match: "plain thing", remind_time: "18:00" }), 0, { targetIds: [plain], today });
    const due = Object.fromEntries((await tasksOf()).map((t) => [t.id, t.due]));
    expect([due[timed], due[plain]]).toEqual([null, today]);
  });

  it("saves what the person changed on the card, and refuses a change that makes no sense", async () => {
    const id = await message({ kind: "note", title: "Draft title", body: "Old" });
    await expect(createChatItems(user.a, id, 0, { edits: { 0: { title: " " } }, today })).rejects.toThrow(/isn’t right/);
    await createChatItems(user.a, id, 0, { edits: { 0: { title: "Better title", body: "New text", kind: "feed" } }, today });
    const { rows } = await pool().query("select title, body from public.notes where user_id = $1 and title = 'Better title'", [user.a]);
    expect(rows).toEqual([{ title: "Better title", body: "New text" }]);
    expect(parseChatActions(await bodyOf(id)).proposals[0].action).toMatchObject({ title: "Better title" });
  });

  it("never sends an email without an address, or one that has no mailbox", async () => {
    const id = await message({ kind: "gmail_send", to: "", subject: "Hi", body: "x" }, { kind: "email_draft", subject: "Hi", body: "x" });
    await expect(createChatItems(user.a, id, 0, { today })).rejects.toThrow();
    await expect(createChatItems(user.a, id, 1, { today })).rejects.toThrow(/mail app/);
    expect(await createChatItems(user.a, id, "all", { today })).toBeNull();
  });
});
