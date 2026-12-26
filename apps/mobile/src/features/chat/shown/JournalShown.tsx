import { dayLabel, previewOf, SHOW_LIMITS } from "@untitled/logic";
import { router } from "expo-router";

import { useState } from "react";

import { ShownEmpty, ShownGroup, ShownMenu, ShownRow } from "./ShownGroup";
import { AppText } from "@/components/ui/AppText";
import { Palette } from "@/constants/theme";
import { useConfirm } from "@/components/ui/Confirm";
import { errorMessage } from "@/lib/api";
import { useJournalActions, useJournalDay } from "@/features/journal/queries";
import { isoDate, timeOf } from "@/lib/dates";

/** The journal entries written on one day, read from the signed-in person's own journal. Each can be opened to change it, or deleted, from here. */
export function JournalShown({ date }: { date: string }) {
  const q = useJournalDay(date);
  const { remove: erase } = useJournalActions();
  const { ask, dialog } = useConfirm();
  const [menu, setMenu] = useState<{ id: string; at: string } | null>(null);
  const [error, setError] = useState("");
  const open = (id: string) => router.push({ pathname: "/journal/[id]", params: { id } });
  async function remove(id: string) {
    if (!(await ask({ title: "Delete this entry?", body: "The entry and its files will be permanently deleted.", confirmLabel: "Delete entry", danger: true }))) return;
    try {
      await erase.mutateAsync(id);
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Couldn’t delete that entry."));
    }
  }
  const entries = (q.data ?? []).slice(0, SHOW_LIMITS.items);
  return (
    <ShownGroup
      tone="violet"
      icon="book-open"
      title={`Journal · ${dayLabel(date, isoDate())}`}
      openLabel="Open journal"
      onOpen={() => router.navigate("/journal")}
    >
      {q.isPending ? <ShownEmpty>Loading…</ShownEmpty> : null}
      {q.isError ? <ShownEmpty>Couldn’t load your journal.</ShownEmpty> : null}
      {q.data && entries.length === 0 ? <ShownEmpty>No entries on this day.</ShownEmpty> : null}
      {entries.map((e) => (
        <ShownRow
          key={e.id}
          label={`Open journal entry at ${timeOf(e.created_at)}`}
          onPress={() => open(e.id)}
          onMore={() => setMenu({ id: e.id, at: timeOf(e.created_at) })}
        >
          <AppText variant="small" color={Palette.fgSubtle}>
            {timeOf(e.created_at)}
            {e.attachments.length ? ` · ${e.attachments.length} ${e.attachments.length === 1 ? "file" : "files"}` : ""}
          </AppText>
          <AppText variant="body" numberOfLines={3}>
            {previewOf(e.body) || "Attachment only"}
          </AppText>
        </ShownRow>
      ))}
      {error ? <ShownEmpty>{error}</ShownEmpty> : null}
      {dialog}
      {menu ? (
        <ShownMenu
          title={`Entry at ${menu.at}`}
          onClose={() => setMenu(null)}
          choices={[
            { icon: "pen", label: "Open and edit", onPress: () => open(menu.id) },
            { icon: "trash", label: "Delete", danger: true, onPress: () => void remove(menu.id) },
          ]}
        />
      ) : null}
    </ShownGroup>
  );
}
