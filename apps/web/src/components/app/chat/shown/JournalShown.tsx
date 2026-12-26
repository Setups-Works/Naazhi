"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { faBookOpen, faEllipsis } from "@fortawesome/free-solid-svg-icons";
import { dayLabel, previewOf, SHOW_LIMITS } from "@untitled/logic";
import { Icon as FA } from "@/components/ui/Icon";
import { api } from "../../../../lib/api/client";
import { http } from "../../../../lib/api/rest";
import { isoDate } from "../../../../lib/dates";
import { fmtTime } from "../../../../lib/prefs";
import { qk } from "../../../../lib/query/keys";
import { useConfirm } from "../../../ui/Confirm";
import Menu, { MenuItem, MenuSeparator } from "../../../ui/Menu";
import ItemEditor from "./ItemEditor";
import ShownGroup, { ShownEmpty, ShownRow } from "./ShownGroup";

type Row = { id: string; body: string; created_at: string; attachments: unknown[] };

/** The journal entries written on one day, read from the signed-in person's own journal. Each can be changed or deleted here. */
export default function JournalShown({ date }: { date: string }) {
  const sb = useMemo(api, []);
  const qc = useQueryClient();
  const { ask, dialog } = useConfirm();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const today = isoDate();
  const q = useQuery({
    queryKey: qk.chatShow.journal(date),
    queryFn: async () => {
      const { data, error } = await sb
        .from("journal_entries")
        .select("id,body,created_at,attachments")
        .eq("entry_date", date)
        .order("created_at")
        .limit(SHOW_LIMITS.items);
      if (error) throw error;
      return data as Row[];
    },
  });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: qk.chatShow.all }), qc.invalidateQueries({ queryKey: qk.journal.all })]);
  async function save(id: string, body: string) {
    const { error: failed } = await sb.from("journal_entries").update({ body, updated_at: new Date().toISOString() }).eq("id", id);
    if (failed) throw failed;
    await refresh();
    setEditing(null);
  }
  async function remove(id: string) {
    if (!(await ask({ title: "Delete this entry?", body: "The entry and its files will be permanently deleted.", confirmLabel: "Delete entry", danger: true }))) return;
    try {
      // This address also removes the entry's files.
      await http.delete(`/api/v1/journal/${id}`);
      setError("");
    } catch {
      setError("Couldn’t delete that entry.");
    }
    await refresh();
  }
  const href = `/dashboard/journal?d=${date}`;
  const rows = q.data ?? [];
  return (
    <>
    {dialog}
    <ShownGroup tone="violet" icon={faBookOpen} title={`Journal · ${dayLabel(date, today)}`} openLabel="Open journal" openHref={href}>
      {q.isPending && <ShownEmpty>Loading…</ShownEmpty>}
      {q.isError && <ShownEmpty>Couldn’t load your journal.</ShownEmpty>}
      {q.data && rows.length === 0 && <ShownEmpty>No entries on this day.</ShownEmpty>}
      {rows.map((e) => (
        <ShownRow key={e.id} href={href} label={`Open journal entry at ${fmtTime(e.created_at)}`}
          after={
            <Menu label={`Change the entry of ${fmtTime(e.created_at)}`} trigger={<FA icon={faEllipsis} />} compact className="mr-1">
              <MenuItem onSelect={() => setEditing(e.id)}>Edit</MenuItem>
              <MenuSeparator />
              <MenuItem danger onSelect={() => void remove(e.id)}>
                Delete
              </MenuItem>
            </Menu>
          }
          below={editing === e.id && <ItemEditor label="Journal entry" body={e.body} onCancel={() => setEditing(null)} onSave={(next) => save(e.id, next.body)} />}
        >
          <span className="text-[12px] text-fg-subtle">
            {fmtTime(e.created_at)}
            {e.attachments.length > 0 ? ` · ${e.attachments.length} ${e.attachments.length === 1 ? "file" : "files"}` : ""}
          </span>
          <span className="line-clamp-3 text-[14.5px]">{previewOf(e.body) || "Attachment only"}</span>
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
