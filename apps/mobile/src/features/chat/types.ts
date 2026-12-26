import type { Attachment } from "@untitled/types";

export type Chat = {
  id: string;
  title: string;
  updated_at: string;
  last_read_at: string;
  pinned: boolean;
  folder_id: string | null;
  share_token: string | null;
  /** Set on a sub chat: the chat it belongs to, and the answer it started from. */
  parent_id: string | null;
  parent_message_id: string | null;
};
export type Message = { id: string; role: "user" | "assistant"; body: string; created_at: string; attachments: Attachment[] };
export type AiProvider = { id: string; label: string; note: string; runtime: "server" | "client"; available: boolean; /** What it can do besides text answers. */ can?: readonly ("web" | "think" | "photos")[] };
