import { toDate } from "./dates";

/** A chat's name while it has no name of its own: the assistant gives it one with the first new answer. */
export const SUB_CHAT_MARK = "(sub chat)";
export const subChatTitle = (parent: string) => `${parent.replace(SUB_CHAT_MARK, "").trim().slice(0, 180)} ${SUB_CHAT_MARK}`;

type Linked = { id: string; updated_at: string; pinned: boolean; parent_id?: string | null };
/** A main chat with its sub chats under it, in the order they are drawn. `updated_at` is the newest of them all, so the family moves up together. */
export type ChatFamily<T> = { updated_at: string; pinned: boolean; rows: { chat: T; sub: boolean }[] };

/**
 * Puts sub chats under their main chat. The list may be filtered (unread, a folder): a sub chat whose main chat isn't in it stands on its
 * own, and so does a pinned one. A sub chat of a sub chat sits under the same main chat, one step in, so names stay readable.
 */
export function chatFamilies<T extends Linked>(chats: T[]): ChatFamily<T>[] {
  const byId = new Map(chats.map((c) => [c.id, c]));
  const rootOf = (c: T) => {
    const seen = new Set<string>();
    let at = c;
    while (!at.pinned && at.parent_id && byId.has(at.parent_id) && !seen.has(at.id)) {
      seen.add(at.id);
      at = byId.get(at.parent_id)!;
    }
    return at;
  };
  const time = (iso: string) => toDate(iso).getTime();
  const families = new Map<string, T[]>();
  for (const c of chats) {
    const root = rootOf(c).id;
    families.set(root, [...(families.get(root) ?? []), c]);
  }
  return [...families]
    .map(([id, members]) => {
      const root = byId.get(id)!;
      const subs = members.filter((c) => c.id !== id).sort((a, b) => time(b.updated_at) - time(a.updated_at));
      const newest = subs.length && time(subs[0].updated_at) > time(root.updated_at) ? subs[0].updated_at : root.updated_at;
      return { updated_at: newest, pinned: root.pinned, rows: [{ chat: root, sub: false }, ...subs.map((chat) => ({ chat, sub: true }))] };
    })
    .sort((a, b) => time(b.updated_at) - time(a.updated_at));
}
