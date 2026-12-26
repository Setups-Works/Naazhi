import { addDays, clockLabel, clockOf, dayLabel, TASK_SCOPE_LABEL, tasksInScope, type TaskScope } from "@untitled/logic";
import type { Task } from "@untitled/types";
import { router } from "expo-router";
import { useState } from "react";

import { ShownEmpty, ShownGroup, ShownMenu, ShownRow, ShownTick } from "./ShownGroup";
import { AppText } from "@/components/ui/AppText";
import { useConfirm } from "@/components/ui/Confirm";
import { Palette } from "@/constants/theme";
import { useTaskActions, useTasks } from "@/features/tasks/queries";
import { errorMessage } from "@/lib/api";
import { isoDate } from "@/lib/dates";

/**
 * The person's open to-dos for a scope (today, overdue, upcoming, or all open), from the same cached list as the Plan tab. They can be
 * ticked, moved and deleted here; one that is ticked or moved stays on the card, so it can be put back.
 */
export function TasksShown({ scope }: { scope: TaskScope }) {
  const q = useTasks();
  const today = isoDate();
  const { patch, toggle, remove } = useTaskActions(today);
  const { ask, dialog } = useConfirm();
  const [touched, setTouched] = useState<string[]>([]);
  const [menu, setMenu] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const all = q.data ?? [];
  const { items: due, total } = tasksInScope(all, scope, today);
  const more = total - due.length;
  const items = [...due, ...all.filter((t) => touched.includes(t.id) && !due.some((d) => d.id === t.id))];

  async function run(work: Promise<unknown>) {
    setError("");
    try {
      await work;
    } catch (e) {
      setError(errorMessage(e, "Couldn’t save that change."));
    }
  }
  const keep = (t: Task) => setTouched((c) => (c.includes(t.id) ? c : [...c, t.id]));
  const move = (t: Task, due_date: string | null) => {
    keep(t);
    void run(patch.mutateAsync({ id: t.id, changes: { due_date, start_date: null, ...(due_date ? {} : { remind_time: null, recurrence: null }) } }));
  };
  const open = (t: Task) => router.push({ pathname: "/task/[id]", params: { id: t.id } });

  return (
    <ShownGroup
      tone="amber"
      icon="list-check"
      title={TASK_SCOPE_LABEL[scope]}
      openLabel="Open to-dos"
      onOpen={() => router.navigate("/todo")}
      note={more > 0 ? `${more} more in your to-do list` : undefined}
    >
      {q.isPending ? <ShownEmpty>Loading…</ShownEmpty> : null}
      {q.data && items.length === 0 ? <ShownEmpty>Nothing here. You’re clear.</ShownEmpty> : null}
      {items.map((t) => (
        <ShownRow
          key={t.id}
          label={`Open to-do: ${t.title}`}
          onPress={() => open(t)}
          onMore={() => setMenu(t)}
          before={
            <ShownTick
              done={t.done}
              label={`Done: ${t.title}`}
              onPress={() => {
                keep(t);
                void run(toggle.mutateAsync(t));
              }}
            />
          }
        >
          <AppText variant="bodyStrong" numberOfLines={2} color={t.done ? Palette.fgMuted : undefined} style={t.done ? { textDecorationLine: "line-through" } : undefined}>
            {t.title}
          </AppText>
          <AppText variant="small" color={Palette.fgSubtle}>
            {t.due_date ? dayLabel(t.due_date, today) : "No due date"}
            {t.due_date && clockOf(t.remind_time) ? `, ${clockLabel(clockOf(t.remind_time)!)}` : ""}
          </AppText>
        </ShownRow>
      ))}
      {error ? <ShownEmpty>{error}</ShownEmpty> : null}
      {dialog}
      {menu ? (
        <ShownMenu
          title={menu.title}
          onClose={() => setMenu(null)}
          choices={[
            { icon: "pen", label: "Open and edit", onPress: () => open(menu) },
            { icon: "calendar-day", label: "Move to today", onPress: () => move(menu, today) },
            { icon: "calendar-day", label: "Move to tomorrow", onPress: () => move(menu, addDays(today, 1)) },
            { icon: "calendar-day", label: "Move to next week", onPress: () => move(menu, addDays(today, 7)) },
            {
              icon: "trash",
              label: "Delete",
              danger: true,
              onPress: () =>
                void ask({ title: "Delete this to-do?", body: `“${menu.title}” will be permanently deleted.`, confirmLabel: "Delete", danger: true }).then((yes) => (yes ? run(remove.mutateAsync(menu.id)) : undefined)),
            },
          ]}
        />
      ) : null}
    </ShownGroup>
  );
}
