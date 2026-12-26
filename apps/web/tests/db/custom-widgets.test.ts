import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { newBlock, type CustomWidgetInput } from "@untitled/logic/customWidgets";

/** Custom widgets against the real PostgreSQL, with stand-ins for the AI, Google and Zoho. */
const ai = vi.hoisted(() => ({ answer: "", fail: false }));
const google = vi.hoisted(() => ({ on: true, events: [] as object[] }));
vi.mock("../../src/server/services/automation/run", async () => {
  const { ServiceError } = await import("../../src/server/errors");
  return {
    aiFor: async () => ({}),
    write: async () => {
      if (ai.fail) throw new ServiceError(429, "Busy.");
      return ai.answer;
    },
  };
});
vi.mock("../../src/server/services/composio", async (original) => {
  const { ConflictError } = await import("../../src/server/errors");
  const need = () => {
    if (!google.on) throw new ConflictError("Connect Google Calendar in Settings first.");
  };
  return { ...(await original<object>()), upcomingGoogleEvents: async () => (need(), google.events), listComposioItems: async () => (need(), { rows: [{ id: "m", title: "Hello", subtitle: "Ada", url: "javascript:alert(1)" }] }) };
});

import { pool } from "../../src/server/db/pool";
import { userDb } from "../../src/server/db/builders";
import { create, data, describe as describeWidget, preview, remove, update } from "../../src/server/services/widgets/widgets.service";

const q = async <T extends object>(sql: string, v: unknown[] = []) => (await pool().query<T>(sql, v)).rows;
const w = (blocks: CustomWidgetInput["blocks"], title = "Mine"): CustomWidgetInput => ({ title, tint: "blue", details: true, blocks });
const stamp = Date.now().toString(36);
let me = "";
let other = "";
const soon = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const rows = async (block: CustomWidgetInput["blocks"][number], user = me) => (await preview(user, w([block]), "UTC")).blocks[0]!;

describe.skipIf(!process.env.RUN_DB_TESTS)("custom widgets", () => {
  beforeAll(async () => {
    const make = async (n: string) => (await q<{ id: string }>("insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id", [`widgets-${n}-${stamp}@example.test`]))[0]!.id;
    me = await make("me");
    other = await make("other");
    const today = new Date().toISOString().slice(0, 10);
    await q("insert into public.tasks (user_id,title,due_date,done) values ($1,'Pay 100% rent',$2,false),($1,'Later',$2::date + 5,false),($1,'Finished',$2,true),($3,'Not mine',$2,false)", [me, today, other]);
    await q("insert into public.calendar_events (user_id,title,start_at,end_at,calendar_id,external_id) values ($1,'Standup',$2,$3,'default',null),($1,'Imported',$4,$5,'google','g1'),($1,'Over',$6,$7,'default',null)", [me, soon(2), soon(3), soon(4), soon(5), soon(-3), soon(-2)]);
    await q("insert into public.notes (user_id,title,body,pinned) values ($1,'Plan','**Bold** plan',true),($1,'Other','x',false)", [me]);
  });
  beforeEach(() => Object.assign(google, { on: true, events: [{ id: "g1", title: "Imported", location: "", start: soon(4), end: soon(5), all_day: false, url: "https://calendar.google.com/e" }] }));
  afterAll(async () => {
    await q("delete from auth.users where id = any($1::uuid[])", [[me, other]]);
    await pool().end();
  });

  it("joins Naazhi's calendar and Google's, once each, without what is over", async () => {
    const b = await rows(newBlock("calendar", { count: 2 }));
    expect(b.rows.map((r) => r.title)).toEqual(["Standup", "Imported"]);
    google.on = false;
    expect((await rows(newBlock("calendar"))).rows.map((r) => r.title)).toEqual(["Standup", "Imported"]);
    expect(await rows(newBlock("calendar", { show: "google" }))).toMatchObject({ rows: [], problem: "Connect Google Calendar in Settings first." });
  });

  it("reads only this person's open to-dos, and finds words with special signs", async () => {
    expect((await rows(newBlock("tasks", { show: "open" }))).rows.map((r) => r.title)).toEqual(["Pay 100% rent", "Later"]);
    expect((await rows(newBlock("tasks", { show: "open", match: "100%" }))).rows).toHaveLength(1);
    expect((await rows(newBlock("tasks", { show: "open" }), other)).rows.map((r) => r.title)).toEqual(["Not mine"]);
  });

  it("shows pinned notes as plain text and never passes on an unsafe address", async () => {
    expect((await rows(newBlock("notes", { show: "pinned" }))).rows).toMatchObject([{ title: "Plan", detail: "Bold plan" }]);
    expect((await rows(newBlock("mail"))).rows[0]!.web).toBe("https://mail.google.com/");
  });

  it("answers for every kind of block", async () => {
    for (const source of ["journal", "chats", "health", "news", "text", "buttons", "countdown"] as const) expect((await rows(newBlock(source))).problem).toBe("");
    for (const show of ["streak", "onthisday"]) expect((await rows(newBlock("journal", { show }))).problem).toBe("");
  });

  it("keeps widgets private, and to a limit", async () => {
    const { id } = await create(me, w([newBlock("tasks")]));
    expect((await data(me, "Asia/Kolkata")).map((x) => x.title)).toEqual(["Mine"]);
    expect(await data(other, "UTC")).toEqual([]);
    // A phone's home screen also gets the ready-made ones, first.
    expect((await data(me, "UTC", true)).map((x) => x.id)).toEqual(["TasksWidget", "QuickWidget", "HealthWidget", "JournalWidget", expect.any(String)]);
    await expect(update(other, id, w([newBlock("notes")]))).rejects.toThrow("isn’t there");
    await expect(remove(other, id)).rejects.toThrow("isn’t there");
    await update(me, id, w([newBlock("notes")], "Changed"));
    expect((await data(me, "bad zone"))[0]).toMatchObject({ title: "Changed", blocks: [{ source: "notes" }] });
    // The person's own database role may read but not write past the service.
    expect((await userDb(me).from("custom_widgets").insert({ user_id: me, title: "x", blocks: [{}] })).error).toBeTruthy();
    await Promise.all(Array.from({ length: 22 }, () => create(me, w([newBlock("tasks")])).catch(() => null)));
    expect(await data(me, "UTC")).toHaveLength(20);
  });

  it("turns a sentence into a widget, with or without the AI", async () => {
    ai.answer = 'Here: {"title":"Next 2","tint":"blue","blocks":[{"source":"calendar","show":"nonsense","count":2},{"source":"rockets"}]}';
    expect(await describeWidget(me, "my next 2 meetings")).toMatchObject({ title: "Next 2", blocks: [{ source: "calendar", show: "both", count: 2 }] });
    ai.fail = true;
    expect(await describeWidget(me, "my next 2 meetings")).toMatchObject({ title: "Next meetings", blocks: [{ count: 2 }] });
    await expect(describeWidget(me, "something nice")).rejects.toThrow("Busy.");
  });
});
