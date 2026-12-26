import type { Attachment } from "@untitled/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { FILES_BUCKET } from "@/features/attachments/useSignedUrls";
import { dbQuery } from "@/features/chat/db";
import { useJournal, useJournalActions } from "@/features/journal/queries";
import { useNoteActions, useNotes } from "@/features/notes/queries";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

export type FileSource = "note" | "journal" | "chat";
export type LibraryFile = {
  key: string;
  att: Attachment;
  added: string;
  /** Where it is, in words: "Note · Goa trip". */
  label: string;
  source: FileSource;
  /** The note, entry or message the file is attached to, with everything attached there. */
  rowId: string;
  rowFiles: Attachment[];
  /** What to open for `source`: the note, the entry or the chat. */
  openId: string;
};
type ChatRow = { id: string; chat_id: string; attachments: Attachment[] | null; created_at: string; chats: { title: string } | null };

/** Every file attached to a note, a journal entry or a chat message: the same list as the web Library. */
export function useLibraryFiles() {
  const notesQ = useNotes();
  const journalQ = useJournal();
  const chatQ = useQuery({
    queryKey: qk.libraryChatFiles,
    queryFn: async () =>
      (await dbQuery<ChatRow[]>({ table: "chat_messages", op: "select", columns: "id,chat_id,attachments,created_at,chats(title)", order: [{ column: "created_at", ascending: false }], limit: 2000 })) ?? [],
    select: (rows) => rows.filter((r) => r.attachments?.length),
  });

  const files = useMemo(() => {
    const out: LibraryFile[] = [];
    const add = (source: FileSource, rowId: string, openId: string, label: string, added: string, atts: Attachment[] | null) => {
      for (const att of atts ?? []) out.push({ key: `${source}:${rowId}:${att.path}`, att, added, label, source, rowId, rowFiles: atts ?? [], openId });
    };
    for (const n of notesQ.data ?? []) add("note", n.id, n.id, `Note · ${n.title || "Untitled"}`, n.created_at, n.attachments);
    for (const j of journalQ.data ?? []) add("journal", j.id, j.id, `Journal · ${j.entry_date}`, j.created_at, j.attachments);
    for (const m of chatQ.data ?? []) add("chat", m.id, m.chat_id, `Chat · ${m.chats?.title ?? "Untitled"}`, m.created_at, m.attachments);
    return out;
  }, [notesQ.data, journalQ.data, chatQ.data]);

  const all = [notesQ, journalQ, chatQ];
  return {
    files,
    pending: all.some((q) => q.isPending),
    failed: all.some((q) => q.isError),
    refetch: () => Promise.all(all.map((q) => q.refetch())),
  };
}

/** Rename and delete work on the note, entry or message that holds the file. */
export function useLibraryActions() {
  const qc = useQueryClient();
  const notes = useNoteActions().update;
  const journal = useJournalActions().update;
  const save = async (f: LibraryFile, attachments: Attachment[]) => {
    if (f.source === "note") await notes.mutateAsync({ id: f.rowId, attachments });
    else if (f.source === "journal") await journal.mutateAsync({ id: f.rowId, attachments });
    else await dbQuery({ table: "chat_messages", op: "update", values: { attachments }, filters: [{ column: "id", op: "eq", value: f.rowId }], returning: null });
  };
  const onSettled = () => qc.invalidateQueries({ queryKey: qk.libraryChatFiles });
  const rename = useMutation({
    mutationFn: ({ file, name }: { file: LibraryFile; name: string }) => save(file, file.rowFiles.map((a) => (a.path === file.att.path ? { ...a, name: name.slice(0, 200) } : a))),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: async (file: LibraryFile) => {
      // The row first: if that can't be saved the file is still there, rather than a card that opens nothing.
      await save(file, file.rowFiles.filter((a) => a.path !== file.att.path));
      await api.post("/api/v1/storage/remove", { bucket: FILES_BUCKET, paths: [file.att.path] }).catch(() => undefined);
    },
    onSettled,
  });
  return { rename, remove };
}
