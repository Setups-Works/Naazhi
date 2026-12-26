import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { completeTask } from "@untitled/api-client";
import type { Draft } from "@untitled/logic";
import { firstDue } from "@untitled/logic";
import type { ItemResponse, Task, TaskList } from "@untitled/types";

import { dbQuery } from "@/features/chat/db";
import { requestReplan } from "@/features/notifications/useNotificationSync";
import { api } from "@/lib/api";
import { getRuntimePrefs } from "@/lib/preferences";
import { qk } from "@/lib/queryKeys";
import { notePositiveMoment } from "@/features/review/reviewPrompt";

// Same reads the web makes: the generic /api/v1/db door for lists of everything, the REST endpoints for writes.
const TASK_COLS = "id,title,description,priority,list_id,due_date,start_date,remind_time,done,done_at,cancelled,archived,recurrence,parent_id,created_at";
const LIST_COLS = "id,name,color,created_at";
const listsKey = ["task-lists"] as const;

const NO_TASKS: Task[] = [];
/** Every row of a list asks for its sub-tasks, so the grouping is worked out once per loaded list, not once per row. */
const grouped = new WeakMap<Task[], Map<string, Task[]>>();
const byParent = (all: Task[]) => {
  let map = grouped.get(all);
  if (!map) {
    map = new Map();
    for (const t of all) if (t.parent_id) map.set(t.parent_id, [...(map.get(t.parent_id) ?? []), t]);
    grouped.set(all, map);
  }
  return map;
};
const topLevel = (all: Task[]) => all.filter((t) => !t.parent_id);

/** Every task, sub-tasks included. One cached read serves all three hooks below. */
export function useAllTasks<T = Task[]>(select?: (all: Task[]) => T) {
  return useQuery({
    queryKey: qk.tasks,
    // Open and newest first, so that past the limit it is old finished to-dos that are left out, never the one just added.
    queryFn: async () => {
      const rows = await dbQuery<Task[]>({
        table: "tasks",
        op: "select",
        columns: TASK_COLS,
        order: [
          { column: "done", ascending: true },
          { column: "created_at", ascending: false },
        ],
        limit: 5000,
      });
      return (rows ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    select,
  });
}

/** The to-dos themselves. Sub-tasks belong to their to-do's page, not to lists, counts or the calendar. */
export const useTasks = () => useAllTasks(topLevel);

/** The sub-tasks of one to-do, oldest first. */
export function useSubTasks(parentId: string): Task[] {
  return useAllTasks(byParent).data?.get(parentId) ?? NO_TASKS;
}

export function useTaskLists() {
  return useQuery({
    queryKey: listsKey,
    queryFn: async () =>
      (await dbQuery<TaskList[]>({
        table: "task_lists",
        op: "select",
        columns: LIST_COLS,
        order: [{ column: "created_at", ascending: true }],
      })) ?? [],
  });
}

type Changes = Partial<
  Pick<Task, "title" | "description" | "priority" | "list_id" | "due_date" | "start_date" | "remind_time" | "recurrence" | "done" | "done_at" | "cancelled" | "archived">
>;

/** All task writes. Each updates the cached list at once (so Home and To-do agree) and rolls back if the server refuses. */
export function useTaskActions(today: string) {
  const qc = useQueryClient();
  const refresh = () => {
    // Reminder times may have changed: plan the phone's reminders again.
    requestReplan();
    return qc.invalidateQueries({ queryKey: qk.tasks });
  };
  const mapAll = (fn: (all: Task[]) => Task[]) => qc.setQueryData<Task[]>(qk.tasks, (old) => (old ? fn(old) : old));
  const snapshot = async () => {
    await qc.cancelQueries({ queryKey: qk.tasks });
    return qc.getQueryData<Task[]>(qk.tasks);
  };
  const rollback = (_e: unknown, _v: unknown, ctx?: { before?: Task[] }) => {
    if (ctx?.before) qc.setQueryData(qk.tasks, ctx.before);
  };

  const patch = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: Changes }) => api.patch<ItemResponse<Task>>(`/api/v1/tasks/${id}`, changes),
    onMutate: async ({ id, changes }) => {
      const before = await snapshot();
      mapAll((all) => all.map((t) => (t.id === id ? { ...t, ...changes } : t)));
      return { before };
    },
    onError: rollback,
    onSettled: refresh,
  });

  const add = useMutation({
    mutationFn: (d: Draft) =>
      api.post<ItemResponse<Task>>("/api/v1/tasks", {
        title: d.title,
        description: d.description,
        due_date: firstDue(d.due_date, d.recurrence, today),
        priority: d.priority,
        list_id: d.list_id,
        recurrence: d.recurrence,
        remind_time: d.remind_time ?? null,
        start_date: d.start_date ?? null,
        ...(d.parent_id ? { parent_id: d.parent_id } : {}),
      }),
    onSettled: refresh,
  });

  /** Complete / un-complete. The server creates the next one of a repeating task in the same step, exactly once, as for the web. */
  const toggle = useMutation({
    // With "Archive completed tasks" on (Settings → To-do), a finished task goes straight to the archive.
    mutationFn: (t: Task) => completeTask(api, t.id, { done: !t.done, today, archive: !t.done && getRuntimePrefs().archiveCompleted }),
    onMutate: async (t) => {
      const before = await snapshot();
      mapAll((all) => all.map((x) => (x.id === t.id ? { ...x, done: !t.done, done_at: !t.done ? new Date().toISOString() : null } : x)));
      return { before };
    },
    onError: rollback,
    // Finishing a task is a good moment: it may be when the Play review card appears (features/review).
    onSuccess: (_data, t) => {
      if (!t.done) notePositiveMoment("task_done");
    },
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete<{ ok: true }>(`/api/v1/tasks/${id}`),
    onMutate: async (id) => {
      const before = await snapshot();
      mapAll((all) => all.filter((t) => t.id !== id));
      return { before };
    },
    onError: rollback,
    onSettled: refresh,
  });

  const archiveCompleted = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.patch(`/api/v1/tasks/${id}`, { archived: true })));
    },
    onSettled: refresh,
  });

  return { patch, add, toggle, remove, archiveCompleted };
}

export function useListActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: listsKey });
  const add = useMutation({
    mutationFn: ({ name, color }: { name: string; color: string }) =>
      dbQuery<TaskList>({ table: "task_lists", op: "insert", values: { name, color }, returning: LIST_COLS, single: "single" }),
    onSettled: refresh,
  });
  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      dbQuery({ table: "task_lists", op: "update", values: { name }, filters: [{ column: "id", op: "eq", value: id }] }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => dbQuery({ table: "task_lists", op: "delete", filters: [{ column: "id", op: "eq", value: id }] }),
    onSettled: () => {
      void refresh();
      void qc.invalidateQueries({ queryKey: qk.tasks });
    },
  });
  return { add, rename, remove };
}
