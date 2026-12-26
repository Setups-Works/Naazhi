import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Copying a chat against the real PostgreSQL with Row-Level Security; files live in a map instead of object storage. */
const files = vi.hoisted(() => new Map<string, string>());
vi.mock("../../src/server/storage", async (original) => ({
  ...(await original<object>()),
  getObject: async (_b: string, key: string) => {
    if (!files.has(key)) throw new Error("gone");
    return { stream: new Response(files.get(key)).body, contentType: "text/plain" };
  },
  putObject: async (_b: string, key: string, body: Uint8Array) => void files.set(key, new TextDecoder().decode(body)),
  deleteObjects: async (_b: string, keys: string[]) => keys.forEach((k) => files.delete(k)),
}));
import { pool } from "../../src/server/db/pool";
import { NotFoundError } from "../../src/server/errors";
import { copyChat } from "../../src/server/services/chats/copyChat.service";

const run = Date.now().toString(36);
const user = { a: "", b: "" };
let chat = "";
const ids: string[] = [];

beforeAll(async () => {
  for (const tag of ["a", "b"] as const)
    user[tag] = (await pool().query<{ id: string }>("insert into auth.users (name, email) values ($1, $2) returning id", [tag, `copy-${tag}-${run}@example.test`])).rows[0].id;
  chat = (await pool().query<{ id: string }>("insert into public.chats (user_id, title) values ($1, 'Trip') returning id", [user.a])).rows[0].id;
  const path = `${user.a}/chat/${chat}/ticket.txt`;
  files.set(path, "seat 4");
  const attached = [
    { name: "ticket.txt", path, size: 6, type: "text/plain" },
    { name: "lost.txt", path: `${user.a}/chat/${chat}/lost.txt`, size: 6, type: "text/plain" },
    { name: "other.txt", path: `${user.b}/chat/x/other.txt`, size: 6, type: "text/plain" },
  ];
  for (const [i, [role, body]] of [["user", "One"], ["assistant", "Two"], ["user", "Three"]].entries())
    ids.push(
      (
        await pool().query<{ id: string }>(
          "insert into public.chat_messages (user_id, chat_id, role, body, attachments, created_at) values ($1,$2,$3,$4,$5, now() + $6 * interval '1 second') returning id",
          [user.a, chat, role, body, JSON.stringify(i ? [] : attached), i],
        )
      ).rows[0].id,
    );
});
afterAll(async () => {
  await pool().query("delete from auth.users where id = any($1)", [[user.a, user.b]]);
  await pool().end();
});

const messages = async (id: string) =>
  (await pool().query<{ body: string; attachments: { name: string; path: string }[] }>("select body, attachments from public.chat_messages where chat_id = $1 order by created_at", [id])).rows;

describe("copyChat", () => {
  it("ends a sub chat at the answer, linked to it, with its own copy of each file", async () => {
    const { id, missing } = await copyChat(user.a, chat, ids[1]);
    const rows = await messages(id);
    expect(rows.map((r) => r.body)).toEqual(["One", "Two"]);
    expect(rows[0].attachments.map((x) => x.name)).toEqual(["ticket.txt"]);
    expect(rows[0].attachments[0].path).toContain(`${user.a}/chat/${id}/`);
    expect(files.get(rows[0].attachments[0].path)).toBe("seat 4");
    expect(missing).toBe(2); // one is gone, one belongs to someone else
    const { rows: made } = await pool().query("select title, parent_id, parent_message_id from public.chats where id = $1", [id]);
    expect(made[0]).toEqual({ title: "Trip (sub chat)", parent_id: chat, parent_message_id: ids[1] });
  });
  it("copies the whole chat without a link", async () => {
    const { id } = await copyChat(user.a, chat);
    expect(await messages(id)).toHaveLength(3);
    const { rows } = await pool().query("select title, parent_id from public.chats where id = $1", [id]);
    expect(rows[0]).toEqual({ title: "Trip (copy)", parent_id: null });
  });
  it("refuses someone else's chat and an unknown answer", async () => {
    await expect(copyChat(user.b, chat)).rejects.toThrow(NotFoundError);
    await expect(copyChat(user.a, chat, user.b)).rejects.toThrow(NotFoundError);
  });
});
