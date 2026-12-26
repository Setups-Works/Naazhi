import "server-only";
import { randomUUID } from "node:crypto";
import { subChatTitle } from "@untitled/logic";
import type { Attachment } from "../../../lib/workspace";
import { NotFoundError, ServiceError } from "../../errors";
import { underLimit } from "../../rateLimit";
import { userDb } from "../../session";
import { deleteObjects, getObject, ownsKey, putObject, validKey } from "../../storage";

const BUCKET = "note-files";
const LIMITS = { perHour: 60, messages: 1000, fileBytes: 100_000_000 };

type Row = { id: string; role: string; body: string; created_at: string; attachments: Attachment[] | null };

/**
 * A copy of a chat, or (with `upTo`) a sub chat: everything up to that message, linked to where it began. Every file is copied too, because
 * deleting a chat deletes its files, and the copy must keep its own. `missing` counts the files that couldn't come along.
 */
export async function copyChat(userId: string, chatId: string, upTo?: string): Promise<{ id: string; missing: number }> {
  if (!(await underLimit(`chat-copy:${userId}`, LIMITS.perHour, 3600))) throw new ServiceError(429, "That’s a lot of copies. Try again later.");
  const db = userDb(userId);
  const { data: chat } = await db.from("chats").select("id,title,folder_id").eq("id", chatId).eq("user_id", userId).maybeSingle();
  if (!chat) throw new NotFoundError("That chat isn’t there any more.");
  const { data, error } = await db.from("chat_messages").select("id,role,body,created_at,attachments").eq("chat_id", chatId).order("created_at").limit(LIMITS.messages);
  if (error) throw error;
  const all = (data ?? []) as Row[];
  const end = upTo ? all.findIndex((m) => m.id === upTo) + 1 : all.length;
  if (upTo && !end) throw new NotFoundError("That answer isn’t there any more.");

  const title = upTo ? subChatTitle(chat.title as string) : `${(chat.title as string).slice(0, 190)} (copy)`;
  const made = await db.from("chats").insert({ title, folder_id: chat.folder_id, ...(upTo ? { parent_id: chatId, parent_message_id: upTo } : {}) }).select("id").single();
  if (made.error || !made.data) throw made.error ?? new Error("chat");
  const id = made.data.id as string;

  const written: string[] = [];
  let missing = 0;
  let room = LIMITS.fileBytes;
  const copyFile = async (a: Attachment): Promise<Attachment | null> => {
    if (!validKey(a.path) || !ownsKey(userId, a.path) || a.size > room) return null;
    try {
      const file = await getObject(BUCKET, a.path);
      const bytes = new Uint8Array(await new Response(file.stream).arrayBuffer());
      const path = `${userId}/chat/${id}/${randomUUID()}-${a.path.split("/").pop()!.replace(/^[0-9a-f-]{36}-/i, "")}`;
      await putObject(BUCKET, path, bytes, file.contentType);
      written.push(path);
      room -= bytes.byteLength;
      return { ...a, path };
    } catch {
      return null;
    }
  };
  try {
    const rows = [];
    for (const m of all.slice(0, end)) {
      const files: Attachment[] = [];
      for (const a of m.attachments ?? []) {
        const copy = await copyFile(a);
        if (copy) files.push(copy);
        else missing += 1;
      }
      rows.push({ chat_id: id, role: m.role, body: m.body, created_at: m.created_at, attachments: files });
    }
    if (rows.length) {
      const saved = await db.from("chat_messages").insert(rows);
      if (saved.error) throw saved.error;
    }
  } catch (e) {
    // Half a copy is worse than none.
    await db.from("chats").delete().eq("id", id);
    await deleteObjects(BUCKET, written).catch(() => undefined);
    throw e;
  }
  return { id, missing };
}
