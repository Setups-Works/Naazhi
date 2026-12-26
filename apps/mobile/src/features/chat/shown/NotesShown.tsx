import { notesMatching, previewOf } from "@untitled/logic";
import { router } from "expo-router";

import { useState } from "react";

import { ShownEmpty, ShownGroup, ShownMenu, ShownRow } from "./ShownGroup";
import { AppText } from "@/components/ui/AppText";
import { useConfirm } from "@/components/ui/Confirm";
import { errorMessage } from "@/lib/api";
import { useNotes, useTrashActions } from "@/features/notes/queries";

/** The person's notes that match some words (or their latest notes when there are none). Each can be opened to change it, or moved to the Trash, from here. */
export function NotesShown({ query }: { query?: string }) {
  const q = useNotes();
  const { trash } = useTrashActions();
  const { ask, dialog } = useConfirm();
  const [menu, setMenu] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState("");
  const open = (id: string) => router.push({ pathname: "/note/[id]", params: { id } });
  async function remove(n: { id: string; title: string }) {
    if (!(await ask({ title: "Move this note to Trash?", body: `“${n.title}” can be restored for 30 days.`, confirmLabel: "Move to Trash", danger: true }))) return;
    try {
      await trash.mutateAsync([n.id]);
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Couldn’t delete that note."));
    }
  }
  const { items, total } = notesMatching(q.data ?? [], query);
  const more = total - items.length;
  return (
    <ShownGroup
      tone="blue"
      icon="pen-to-square"
      title={query ? `Notes · “${query}”` : "Latest notes"}
      openLabel="Open notes"
      onOpen={() => router.navigate("/notes")}
      note={more > 0 ? `${more} more in your notes` : undefined}
    >
      {q.isPending ? <ShownEmpty>Loading…</ShownEmpty> : null}
      {q.isError ? <ShownEmpty>Couldn’t load your notes.</ShownEmpty> : null}
      {q.data && items.length === 0 ? <ShownEmpty>No notes found.</ShownEmpty> : null}
      {items.map((n) => (
        <ShownRow
          key={n.id}
          label={`Open note: ${n.title || "Untitled"}`}
          onPress={() => open(n.id)}
          onMore={() => setMenu({ id: n.id, title: n.title || "Untitled note" })}
        >
          <AppText variant="bodyStrong" numberOfLines={1}>
            {n.title || "Untitled note"}
          </AppText>
          {n.body.trim() ? (
            <AppText variant="small" numberOfLines={2}>
              {previewOf(n.body)}
            </AppText>
          ) : null}
        </ShownRow>
      ))}
      {error ? <ShownEmpty>{error}</ShownEmpty> : null}
      {dialog}
      {menu ? (
        <ShownMenu
          title={menu.title}
          onClose={() => setMenu(null)}
          choices={[
            { icon: "pen", label: "Open and edit", onPress: () => open(menu.id) },
            { icon: "trash", label: "Move to Trash", danger: true, onPress: () => void remove(menu) },
          ]}
        />
      ) : null}
    </ShownGroup>
  );
}
