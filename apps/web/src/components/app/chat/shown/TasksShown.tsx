"use client";
import { useState } from "react";
import { faCheck, faEllipsis, faListCheck } from "@fortawesome/free-solid-svg-icons";
import { addDays, clockLabel, clockOf, dayLabel, TASK_SCOPE_LABEL, tasksInScope, type TaskScope } from "@untitled/logic";
import { Icon as FA } from "@/components/ui/Icon";
import { useTaskActions, useTasks } from "../../../../features/tasks/queries";
import { isoDate } from "../../../../lib/dates";
import type { Task } from "../../../../lib/workspace";
import { useConfirm, usePrompt } from "../../../ui/Confirm";
import Menu, { MenuItem, MenuLabel, MenuSeparator } from "../../../ui/Menu";
import ShownGroup, { ShownEmpty, ShownRow } from "./ShownGroup";

/**
 * The person's open to-dos for a scope (today, overdue, upcoming, or all open), from the same cached list as the To-do page. They can be
 * ticked, renamed, moved and deleted here; one that is ticked or moved stays on the card, so it can be put back.
 */
export default function TasksShown({ scope }: { scope: TaskScope }) {
  const { tasks, isPending } = useTasks();
  const today = isoDate();
  const [error, setError] = useState("");
  const { patch, toggle, remove } = useTaskActions(setError, today);
  const { ask, dialog: confirmDialog } = useConfirm();
  const { prompt, dialog: promptDialog } = usePrompt();
  const [touched, setTouched] = useState<string[]>([]);
  const own = tasks.filter((t) => !t.parent_id);
  const { items: due, total } = tasksInScope(own, scope, today);
  const more = total - due.length;
  const kept = own.filter((t) => touched.includes(t.id) && !due.some((d) => d.id === t.id));
  const items = [...due, ...kept];
  const keep = (t: Task) => setTouched((c) => (c.includes(t.id) ? c : [...c, t.id]));
  const move = (t: Task, due_date: string | null) => {
    keep(t);
    setError("");
    void patch(t.id, { due_date, start_date: null, ...(due_date ? {} : { remind_time: null, recurrence: null }) });
  };

  return (
    <>
      {confirmDialog}
      {promptDialog}
      <ShownGroup tone="amber" icon={faListCheck} title={TASK_SCOPE_LABEL[scope]} openLabel="Open to-dos" openHref="/dashboard/todo" note={more > 0 ? `${more} more in your to-do list` : undefined}>
        {isPending && <ShownEmpty>Loading…</ShownEmpty>}
        {!isPending && items.length === 0 && <ShownEmpty>Nothing here. You’re clear.</ShownEmpty>}
        {items.map((t) => (
          <ShownRow
            key={t.id}
            href={`/dashboard/todo?task=${encodeURIComponent(t.id)}`}
            label={`Open to-do: ${t.title}`}
            before={
              <button
                type="button"
                role="checkbox"
                aria-checked={t.done}
                aria-label={`Done: ${t.title}`}
                className="grid size-10 shrink-0 cursor-pointer place-items-center"
                onClick={() => {
                  keep(t);
                  setError("");
                  void toggle(t);
                }}
              >
                <span className={`grid size-5 place-items-center rounded-pill border text-[10px] ${t.done ? "border-ink bg-ink text-paper" : "border-ink-4 bg-raised"}`}>{t.done && <FA icon={faCheck} />}</span>
              </button>
            }
            after={
              <Menu label={`Change ${t.title}`} trigger={<FA icon={faEllipsis} />} compact className="mr-1">
                <MenuItem
                  onSelect={async () => {
                    const title = await prompt({ title: "Rename to-do", label: "To-do", initial: t.title, confirmLabel: "Save", validate: (v) => (v.length > 300 ? "Keep it under 300 characters." : null) });
                    if (title) void patch(t.id, { title });
                  }}
                >
                  Rename
                </MenuItem>
                <MenuLabel>Move to</MenuLabel>
                <MenuItem onSelect={() => move(t, today)}>Today</MenuItem>
                <MenuItem onSelect={() => move(t, addDays(today, 1))}>Tomorrow</MenuItem>
                <MenuItem onSelect={() => move(t, addDays(today, 7))}>Next week</MenuItem>
                {!t.recurrence && <MenuItem onSelect={() => move(t, null)}>No date</MenuItem>}
                <MenuSeparator />
                <MenuItem
                  danger
                  onSelect={async () => {
                    if (await ask({ title: "Delete this to-do?", body: <>“{t.title}” will be permanently deleted.</>, confirmLabel: "Delete", danger: true })) void remove([t.id]);
                  }}
                >
                  Delete
                </MenuItem>
              </Menu>
            }
          >
            <span className={`line-clamp-2 text-[14.5px] font-medium ${t.done ? "text-fg-muted line-through" : ""}`}>{t.title}</span>
            <span className="text-[12px] text-fg-subtle">
              {t.due_date ? dayLabel(t.due_date, today) : "No due date"}
              {t.due_date && clockOf(t.remind_time) ? `, ${clockLabel(clockOf(t.remind_time)!)}` : ""}
            </span>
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
