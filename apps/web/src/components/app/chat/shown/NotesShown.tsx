"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { faEllipsis, faPenToSquare } from "@fortawesome/free-solid-svg-icons";
import { notesMatching, previewOf, type ShowNote } from "@untitled/logic";
import { Icon as FA } from "@/components/ui/Icon";
import { api } from "../../../../lib/api/client";
import { qk } from "../../../../lib/query/keys";
import { useConfirm } from "../../../ui/Confirm";
import Menu, { MenuItem, MenuSeparator } from "../../../ui/Menu";
import ItemEditor from "./ItemEditor";
import ShownGroup, { ShownEmpty, ShownRow } from "./ShownGroup";

/** How many notes are read to search through; the cards show the best few. */
const SEARCH_POOL = 300;

/** The person's notes that match some words (or their latest notes when there are none). Each can be changed or moved to the Trash here. */
export default function NotesShown({ query }: { query?: string }) {
  const sb = useMemo(api, []);
  const qc = useQueryClient();
  const { ask, dialog } = useConfirm();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const q = useQuery({
    queryKey: qk.chatShow.notes,
    queryFn: async () => {
      const { data, error } = await sb
        .from("notes")
        .select("id,title,body,updated_at")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(SEARCH_POOL);
      if (error) throw error;
      return data as ShowNote[];
    },
  });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: qk.chatShow.all }), qc.invalidateQueries({ queryKey: qk.notes.all })]);
  async function save(n: ShowNote, next: { title: string; body: string }) {
    // The database keeps the text as it was in the note's history, so this can be undone on the note's page.
    const { error: failed } = await sb.from("notes").update({ ...next, updated_at: new Date().toISOString() }).eq("id", n.id);
    if (failed) throw failed;
    await refresh();
    setEditing(null);
  }
  async function trash(n: ShowNote) {
    if (!(await ask({ title: "Move this note to Trash?", body: <>“{n.title || "Untitled"}” can be restored for 30 days.</>, confirmLabel: "Move to Trash", danger: true }))) return;
    const { error: failed } = await sb.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", n.id);
    setError(failed ? "Couldn’t delete that note." : "");
    await refresh();
  }
  const { items, total } = notesMatching(q.data ?? [], query);
  const more = total - items.length;
  return (
    <>
    {dialog}
    <ShownGroup
      tone="blue"
      icon={faPenToSquare}
      title={query ? `Notes · “${query}”` : "Latest notes"}
      openLabel="Open notes"
      openHref="/dashboard/notes"
      note={more > 0 ? `${more} more in your notes` : undefined}
    >
      {q.isPending && <ShownEmpty>Loading…</ShownEmpty>}
      {q.isError && <ShownEmpty>Couldn’t load your notes.</ShownEmpty>}
      {q.data && items.length === 0 && <ShownEmpty>No notes found.</ShownEmpty>}
      {items.map((n) => (
        <ShownRow key={n.id} href={`/dashboard/notes?note=${encodeURIComponent(n.id)}`} label={`Open note: ${n.title || "Untitled"}`}
          after={
            <Menu label={`Change ${n.title || "note"}`} trigger={<FA icon={faEllipsis} />} compact className="mr-1">
              <MenuItem onSelect={() => setEditing(n.id)}>Edit</MenuItem>
              <MenuSeparator />
              <MenuItem danger onSelect={() => void trash(n)}>
                Move to Trash
              </MenuItem>
            </Menu>
          }
          below={editing === n.id && <ItemEditor label="Note" title={n.title} body={n.body} onCancel={() => setEditing(null)} onSave={(next) => save(n, next)} />}
        >
          <span className="line-clamp-1 text-[14.5px] font-medium">{n.title || "Untitled note"}</span>
          {n.body.trim() && <span className="line-clamp-2 text-[13px] text-fg-muted">{previewOf(n.body)}</span>}
        </ShownRow>
      ))}
    </ShownGroup>
    {error && (
      <p className="mt-2 text-[13px] text-critical" role="alert">
        {error}
      </p>
    )}
    </>
  );
}
