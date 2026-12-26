import { draftToRow, type EventDraft } from "@untitled/logic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CalendarEvent } from "@untitled/types";

import { dbQuery } from "@/features/chat/db";
import { qk } from "@/lib/queryKeys";

const COLS = "id,title,description,location,start_at,end_at,all_day,color";

/** The same read the web Calendar makes (/api/v1/db, row-level security), oldest first. */
export function useCalendarEvents() {
  return useQuery({
    queryKey: qk.calendar,
    queryFn: async () =>
      (await dbQuery<CalendarEvent[]>({
        table: "calendar_events",
        op: "select",
        columns: COLS,
        order: [{ column: "start_at", ascending: true }],
        limit: 5000,
      })) ?? [],
  });
}

/** Create, change and delete: the same writes the web Calendar makes, so an event made here is on every device. */
export function useCalendarActions() {
  const qc = useQueryClient();
  const onSettled = () => qc.invalidateQueries({ queryKey: qk.calendar });
  const save = useMutation({
    mutationFn: ({ id, draft }: { id: string | null; draft: EventDraft }) =>
      id
        ? dbQuery({ table: "calendar_events", op: "update", values: { ...draftToRow(draft), updated_at: new Date().toISOString() }, filters: [{ column: "id", op: "eq", value: id }], returning: null })
        : dbQuery({ table: "calendar_events", op: "insert", values: { ...draftToRow(draft), calendar_id: "primary" }, returning: null }),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: (id: string) => dbQuery({ table: "calendar_events", op: "delete", filters: [{ column: "id", op: "eq", value: id }], returning: null }),
    onSettled,
  });
  return { save, remove };
}
