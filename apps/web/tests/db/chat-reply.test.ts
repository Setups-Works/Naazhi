import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiChunk, AiMessage } from "../../src/server/providers/ai";

/** Answering a chat against the real PostgreSQL, with a stand-in for the AI: what it is given, and what is kept of its answer. */
const ai = vi.hoisted(() => ({ seen: [] as { role: string; content: string }[], answer: "" }));
vi.mock("../../src/server/providers/ai/custom", () => ({
  customProvider: {
    id: "custom",
    async *stream({ messages }: { messages: AiMessage[] }): AsyncGenerator<AiChunk> {
      ai.seen = messages;
      yield { type: "text", text: ai.answer };
    },
  },
}));
vi.mock("../../src/server/services/billing/billing.service", async (original) => ({
  ...(await original<object>()),
  aiAccessFor: async () => ({ mode: "byo", planId: null, byo: { model: "m", apiKey: "k", baseUrl: "https://ai.example.test" }, record: async () => undefined }),
}));
vi.mock("../../src/server/storage", async (original) => ({
  ...(await original<object>()),
  getObject: async (_bucket: string, key: string) => ({ stream: new Response(key.endsWith("budget.csv") ? "item,cost\nrent,900" : "\0binary").body! }),
}));

import { pool } from "../../src/server/db/pool";
import { startChatReply } from "../../src/server/services/ai/chat";

const run = Date.now().toString(36);
let user = "";
let chat = "";
beforeAll(async () => {
  user = (await pool().query<{ id: string }>("insert into auth.users (name, email) values ('reply', $1) returning id", [`reply-${run}@example.test`])).rows[0].id;
});
afterAll(async () => {
  await pool().query("delete from auth.users where id = $1", [user]);
  await pool().end();
});
beforeEach(async () => {
  chat = (await pool().query<{ id: string }>("insert into public.chats (user_id, title) values ($1, 'first words') returning id", [user])).rows[0].id;
  ai.answer = "An answer.";
});

let clock = 0;
const say = (role: string, body: string, attachments: unknown[] = []) =>
  pool().query("insert into public.chat_messages (user_id, chat_id, role, body, attachments, created_at) values ($1,$2,$3,$4,$5,$6)", [user, chat, role, body, JSON.stringify(attachments), new Date((clock = Math.max(clock + 1, Date.now()))).toISOString()]);
const reply = async (opts: { redo?: boolean; followUps?: boolean; cards?: number } = {}) => {
  const r = await startChatReply({ userId: user, chatId: chat, providerId: "any", localDate: "2026-12-25", lists: true, ...opts });
  return r.ok ? { ok: true as const, text: await new Response(r.stream).text() } : r;
};
const saved = async () => (await pool().query<{ role: string; body: string }>("select role, body from public.chat_messages where chat_id = $1 order by created_at", [chat])).rows;
const title = async () => (await pool().query<{ title: string }>("select title from public.chats where id = $1", [chat])).rows[0].title;

describe("answering a chat", () => {
  it("names a new chat and keeps the name and the suggestions out of the saved answer", async () => {
    await say("user", "plan a trip to Goa");
    ai.answer = 'Three days is enough.\n<follow-ups>["Make a packing list"]</follow-ups>\n<chat-title>Goa trip plan</chat-title>';
    await reply({ followUps: true, cards: 2 });
    expect((await saved())[1].body).toBe("Three days is enough.");
    expect(await title()).toBe("Goa trip plan");
  });

  it("never renames a chat that already has answers", async () => {
    await say("user", "hi");
    await say("assistant", "Hello");
    await say("user", "more");
    ai.answer = "Sure.<chat-title>Other</chat-title>";
    await reply({ followUps: true });
    expect(await title()).toBe("first words");
  });

  it("writes an answer again in place of the old one, unless its drafts were saved", async () => {
    await say("user", "hi");
    await say("assistant", "Old answer");
    ai.answer = "New answer";
    expect((await reply({ redo: true })).ok).toBe(true);
    expect((await saved()).map((m) => m.body)).toEqual(["hi", "New answer"]);
    expect(ai.seen.some((m) => m.content.includes("Old answer"))).toBe(false);

    await say("user", "note this");
    await say("assistant", 'Ok <created-item>{"kind":"note","path":"/x","action":{"kind":"note","title":"T","body":"B"}}</created-item>');
    expect(await reply({ redo: true })).toMatchObject({ ok: false, status: 409 });
    expect(await saved()).toHaveLength(4);
  });

  it("carries on a long chat: how it began, what matters now, and what was already saved", async () => {
    await say("user", "We are planning Meera's wedding in Kochi");
    await say("assistant", "Lovely.");
    await say("user", "The caterer is called Saffron House, phone after five");
    await say("assistant", 'Noted <created-item>{"kind":"task","path":"/x","action":{"kind":"task","title":"Call Saffron House","description":"","due_date":null}}</created-item>');
    for (let i = 0; i < 20; i++) {
      await say("user", `small talk ${i}`);
      await say("assistant", `reply ${i}`);
    }
    await say("user", "What was the caterer called again?");
    await reply();
    const system = ai.seen[0].content;
    expect(system).toContain("Meera's wedding");
    expect(system).toContain("The caterer is called Saffron House");
    expect(system).toContain("To-do · Call Saffron House");
    expect(ai.seen.filter((m) => m.role !== "system")).toHaveLength(20);
    expect(ai.seen.some((m) => m.role !== "system" && m.content.includes("<created-item>"))).toBe(false);
  });

  it("reads attached text files of the person themselves, and says so when a file can't be opened", async () => {
    const file = (name: string, owner = user) => ({ path: `${owner}/chat/${chat}/${name}`, name, type: name.endsWith("csv") ? "text/csv" : "image/png", size: 10 });
    await say("user", "What do I spend?", [file("budget.csv"), file("photo.png")]);
    await reply();
    const last = ai.seen[ai.seen.length - 1].content;
    expect(last).toContain("rent,900");
    expect(last).toContain(`<attached-file name="photo.png">This file can't be opened here.`);
    await say("user", "And this?", [file("budget.csv", "00000000-0000-4000-8000-000000000000")]);
    await pool().query("delete from public.chat_messages where chat_id = $1 and body = 'What do I spend?'", [chat]);
    await reply({ redo: true });
    expect(ai.seen.some((m) => m.content.includes("rent,900"))).toBe(false);
  });

  it("offers the newer cards only to apps that can draw them", async () => {
    await say("user", "write an email");
    await reply();
    expect(ai.seen[0].content).not.toContain("email_draft");
    await reply({ redo: true, cards: 2 });
    expect(ai.seen[0].content).toContain("email_draft");
  });
});
