import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ItemResponse, Note, Tone } from "@untitled/types";

import { dbQuery } from "@/features/chat/db";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import { readPages } from "@/lib/readPages";
import { notePositiveMoment } from "@/features/review/reviewPrompt";

export function useNotes() {
  return useQuery({
    queryKey: qk.notes,
    queryFn: async () => {
      const data = await readPages<Note>("/api/v1/notes");
      // Match the web's default manual order while keeping pinned notes at the top.
      return data.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.sort_order - a.sort_order);
    },
  });
}

export function useNote(id: string | undefined) {
  const enabled = !!id && id !== "new";
  return useQuery({
    queryKey: [...qk.notes, id],
    enabled,
    queryFn: async () => (await api.get<ItemResponse<Note>>(`/api/v1/notes/${id}`)).data,
  });
}

export type NoteInput = { title: string; body: string; pinned?: boolean; color?: Tone | null; category?: string; attachments?: Note["attachments"]; sort_order?: number; folder_id?: string | null; labels?: string[] };

/** Limits on a note's labels, set by the database and the API (the web's are the same). */
export const LABELS_MAX = 20;
export const LABEL_MAX = 30;

export function useNoteActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.notes });
  const create = useMutation({ mutationFn: (n: NoteInput) => api.post<ItemResponse<Note>>("/api/v1/notes", n), onSuccess: () => notePositiveMoment("note_created"), onSettled: refresh });
  const update = useMutation({
    mutationFn: ({ id, ...changes }: Partial<NoteInput> & { id: string }) => api.patch<ItemResponse<Note>>(`/api/v1/notes/${id}`, changes),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.delete<{ ok: true }>(`/api/v1/notes/${id}`), onSettled: refresh });
  return { create, update, remove };
}

export type NoteFolder = { id: string; name: string };
const FOLDERS_KEY = ["note-folders"] as const;

/** The person's note folders, oldest first (as on the web). */
export function useNoteFolders() {
  return useQuery({
    queryKey: FOLDERS_KEY,
    queryFn: async () =>
      (await dbQuery<NoteFolder[]>({ table: "note_folders", op: "select", columns: "id,name", order: [{ column: "created_at", ascending: true }] })) ?? [],
  });
}

export function useFolderActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: FOLDERS_KEY });
  const add = useMutation({
    mutationFn: (name: string) => dbQuery<NoteFolder>({ table: "note_folders", op: "insert", values: { name }, returning: "id,name", single: "single" }),
    onSettled: refresh,
  });
  const rename = useMutation({
    mutationFn: ({ id, name }: NoteFolder) => dbQuery({ table: "note_folders", op: "update", values: { name }, filters: [{ column: "id", op: "eq", value: id }], returning: null }),
    onSettled: refresh,
  });
  /** Deleting a folder keeps its notes: the database moves them out of it. */
  const remove = useMutation({
    mutationFn: (id: string) => dbQuery({ table: "note_folders", op: "delete", filters: [{ column: "id", op: "eq", value: id }], returning: null }),
    onSettled: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: qk.notes })]),
  });
  return { add, rename, remove };
}

/** Days a note stays in the Trash before it is deleted for good (the same as the web). */
export const TRASH_DAYS = 30;
export type TrashedNote = Note & { deleted_at: string };

const TRASH_KEY = [...qk.notes, "trash"] as const;
const COLUMNS = "id,title,body,category,pinned,color,kind,attachments,updated_at,created_at,sort_order,labels,folder_id,deleted_at";

/** Notes moved to the Trash, newest first. */
export function useTrashedNotes() {
  return useQuery({
    queryKey: TRASH_KEY,
    queryFn: async () =>
      ((await dbQuery<TrashedNote[]>({
        table: "notes",
        op: "select",
        columns: COLUMNS,
        filters: [{ column: "deleted_at", op: "is", value: null, not: true }],
        order: [{ column: "deleted_at", ascending: false }],
        limit: 1000,
      })) ?? []),
  });
}

/** Trash, restore and delete-forever. A trashed note leaves the list and its public link stops working until it is restored. */
export function useTrashActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.notes });
  const trash = useMutation({
    mutationFn: (ids: string[]) =>
      dbQuery({ table: "notes", op: "update", values: { deleted_at: new Date().toISOString() }, filters: [{ column: "id", op: "in", value: ids }], returning: null }),
    onSettled: refresh,
  });
  const restore = useMutation({
    mutationFn: (ids: string[]) => dbQuery({ table: "notes", op: "update", values: { deleted_at: null }, filters: [{ column: "id", op: "in", value: ids }], returning: null }),
    onSettled: refresh,
  });
  /** Deletes notes for good: the rows first, then their files, so a failure never leaves a note pointing at missing files. */
  const erase = useMutation({
    mutationFn: async (list: Note[]) => {
      if (!list.length) return;
      const paths = list.flatMap((n) => (n.attachments ?? []).map((a) => a.path));
      await dbQuery({ table: "notes", op: "delete", filters: [{ column: "id", op: "in", value: list.map((n) => n.id) }], returning: null });
      // The notes are gone either way; a leftover private file is not something to show an error for.
      if (paths.length) await api.post("/api/v1/storage/remove", { bucket: "note-files", paths }).catch(() => undefined);
    },
    onSettled: refresh,
  });
  return { trash, restore, erase };
}
