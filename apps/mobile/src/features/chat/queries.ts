import type { Attachment } from "@untitled/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useDeferredValue } from "react";

import { copyChat } from "@untitled/api-client";

import { api } from "@/lib/api";

import { dbQuery } from "./db";
import type { Chat, Message } from "./types";

const CHAT_COLS = "id,title,updated_at,last_read_at,pinned,folder_id,share_token,parent_id,parent_message_id";
const keys = { chats: ["chats"] as const, messages: (id: string) => ["chat-messages", id] as const, providers: ["ai-providers"] as const };

export function useChats() {
  return useQuery({
    queryKey: keys.chats,
    queryFn: async () =>
      (await dbQuery<Chat[]>({
        table: "chats",
        op: "select",
        columns: CHAT_COLS,
        order: [{ column: "updated_at", ascending: false }],
        limit: 200,
      })) ?? [],
  });
}

/** The chats whose messages contain the words typed (titles are matched by the caller, at once). */
export function useChatSearch(typed: string) {
  const term = useDeferredValue(typed.replace(/[%_\\"',()]/g, " ").replace(/\s+/g, " ").trim());
  const q = useQuery({
    queryKey: ["chat-search", term],
    enabled: term.length > 1,
    queryFn: async () => (await dbQuery<{ chat_id: string }[]>({ table: "chat_messages", op: "select", columns: "chat_id", filters: [{ column: "body", op: "ilike", value: `%${term}%` }], limit: 60 })) ?? [],
  });
  return { term, ids: new Set((q.data ?? []).map((r) => r.chat_id)), searching: q.isFetching };
}

export function useMessages(chatId: string | undefined) {
  return useQuery({
    queryKey: keys.messages(chatId ?? ""),
    enabled: !!chatId && chatId !== "new",
    queryFn: async () =>
      (await dbQuery<Message[]>({
        table: "chat_messages",
        op: "select",
        columns: "id,role,body,created_at,attachments",
        filters: [{ column: "chat_id", op: "eq", value: chatId }],
        order: [{ column: "created_at", ascending: true }],
      })) ?? [],
  });
}

export function useChatActions() {
  const qc = useQueryClient();
  const refreshChats = () => qc.invalidateQueries({ queryKey: keys.chats });

  const createChat = useMutation({
    mutationFn: async (title: string) =>
      dbQuery<Chat>({ table: "chats", op: "insert", values: { title }, returning: CHAT_COLS, single: "single" }),
    onSettled: refreshChats,
  });

  const addMessage = useMutation({
    mutationFn: async ({ chatId, body, attachments = [] }: { chatId: string; body: string; attachments?: Attachment[] }) => {
      const msg = await dbQuery<Message>({
        table: "chat_messages",
        op: "insert",
        values: { chat_id: chatId, role: "user", body, attachments },
        returning: "id,role,body,created_at,attachments",
        single: "single",
      });
      const now = new Date().toISOString();
      await dbQuery({
        table: "chats",
        op: "update",
        values: { updated_at: now, last_read_at: now },
        filters: [{ column: "id", op: "eq", value: chatId }],
      });
      return msg;
    },
    onSettled: (_d, _e, v) => {
      void qc.invalidateQueries({ queryKey: keys.messages(v.chatId) });
      void refreshChats();
    },
  });

  /** New words for a message the person already sent. */
  const editMessage = useMutation({
    mutationFn: ({ id, body }: { id: string; chatId: string; body: string }) =>
      dbQuery({ table: "chat_messages", op: "update", values: { body }, filters: [{ column: "id", op: "eq", value: id }], returning: null }),
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: keys.messages(v.chatId) }),
  });

  const removeChat = useMutation({
    mutationFn: (id: string) => dbQuery({ table: "chats", op: "delete", filters: [{ column: "id", op: "eq", value: id }] }),
    onSettled: refreshChats,
  });

  const patchChat = useMutation({
    mutationFn: ({ id, ...values }: { id: string; title?: string; pinned?: boolean; last_read_at?: string; share_token?: string | null; shared_at?: string | null }) =>
      dbQuery({ table: "chats", op: "update", values, filters: [{ column: "id", op: "eq", value: id }] }),
    onSettled: refreshChats,
  });

  const duplicateChat = useMutation({
    /** With `upTo`, a sub chat: the messages up to that one, linked to the chat it came from. */
    mutationFn: ({ chat, upTo }: { chat: Chat; upTo?: string }) => copyChat(api, chat.id, upTo),
    onSettled: refreshChats,
  });

  return { createChat, addMessage, editMessage, removeChat, patchChat, duplicateChat, refreshChats, refreshMessages: (id: string) => qc.invalidateQueries({ queryKey: keys.messages(id) }) };
}
