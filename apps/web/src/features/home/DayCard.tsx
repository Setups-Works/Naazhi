"use client";
import Link from "next/link";
import { faArrowRight, faCheck, faPlus } from "@fortawesome/free-solid-svg-icons";
import { dayRows, daysAhead, lateTasks, type DayRow } from "@untitled/logic/homeDay";
import { Icon as FA } from "@/components/ui/Icon";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { addDays } from "../../lib/dates";
import type { Task } from "../../lib/workspace";
import type { CalendarEventItem } from "../calendar/types";
import { timeLabel } from "../calendar/utils";

const noon = (iso: string) => new Date(`${iso}T12:00:00`);
/** "Today", "Tomorrow" or "Wednesday". */
export const dayName = (iso: string, today: string) => (iso === today ? "Today" : iso === addDays(today, 1) ? "Tomorrow" : noon(iso).toLocaleDateString(undefined, { weekday: "long" }));

function Tick({ task, onToggle }: { task: Task; onToggle: (t: Task) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={task.done} aria-label={`Mark “${task.title}” ${task.done ? "not done" : "done"}`} onClick={() => onToggle(task)} className="group/tick -m-2 grid size-9 shrink-0 cursor-pointer place-items-center rounded-pill">
      <span className={`grid size-[19px] place-items-center rounded-full text-[10px] text-on-dark transition-shadow duration-(--control) ${task.done ? "bg-accent" : "shadow-[inset_0_0_0_1.5px_var(--line-3)] group-hover/tick:shadow-[inset_0_0_0_1.5px_var(--green-fg)]"}`}>{task.done && <FA icon={faCheck} />}</span>
    </button>
  );
}

function Row({ row, onToggle }: { row: DayRow<CalendarEventItem, Task>; onToggle: (t: Task) => void }) {
  const title = row.kind === "event" ? row.event.title : row.task.title;
  const words = `min-w-0 flex-1 text-[14.5px] leading-snug [overflow-wrap:anywhere] ${row.over ? "text-fg-faint" : "text-fg"} ${row.kind === "task" && row.over ? "line-through" : ""}`;
  return (
    <li className="flex min-h-11 items-center gap-3 border-t py-1.5 first:border-t-0">
      <span className="w-[62px] shrink-0 text-[12.5px] text-fg-subtle tabular-nums">{row.at ? timeLabel(row.at) : row.kind === "event" ? "All day" : ""}</span>
      {row.kind === "task" ? (
        <Tick task={row.task} onToggle={onToggle} />
      ) : (
        <span className="grid w-5 shrink-0 place-items-center" aria-hidden>
          <span className={`h-5 w-[3px] rounded-pill ${row.over ? "bg-line-strong" : "bg-accent"}`} />
        </span>
      )}
      <Link href={row.kind === "event" ? "/dashboard/calendar" : "/dashboard/todo"} className={`${words} rounded-tab py-1`}>
        {title}
      </Link>
    </li>
  );
}

/** Home's first card: seven days to look at, and what is on the chosen one, meetings and to-dos together in the order they happen. */
export default function DayCard({
  today,
  day,
  onDay,
  tasks,
  events,
  ready,
  onToggle,
  onAdd,
}: {
  today: string;
  day: string;
  onDay: (day: string) => void;
  tasks: Task[];
  events: CalendarEventItem[];
  ready: boolean;
  onToggle: (t: Task) => void;
  /** Puts the cursor in the bar above, set to a to-do. */
  onAdd: () => void;
}) {
  const rows = dayRows(events, tasks, day, new Date());
  const late = day === today ? lateTasks(tasks, today) : [];
  const todos = rows.filter((r) => r.kind === "task");
  const done = todos.filter((r) => r.over).length;
  const name = dayName(day, today);
  return (
    <Card aria-label="Your day" className="gap-0">
      <CardHeader className="flex flex-row items-center gap-3">
        <h2 className="m-0 font-serif text-[19px] leading-none font-semibold tracking-[-0.02em]">{name}</h2>
        {todos.length > 0 && (
          <span className="text-[13px] text-fg-subtle tabular-nums">
            {done} of {todos.length} done
          </span>
        )}
        <Link href="/dashboard/todo" className="ml-auto inline-flex items-center gap-1.5 rounded-tab px-1.5 py-1 text-[13px] text-fg-muted hover:text-fg">
          All to-dos <FA icon={faArrowRight} className="text-[11px]" />
        </Link>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Day" className="mt-4 grid grid-cols-7 gap-1">
          {daysAhead(events, tasks, today).map(({ date, count }) => (
            <button
              key={date}
              type="button"
              role="radio"
              aria-checked={date === day}
              aria-label={`${noon(date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}, ${count ? `${count} planned` : "nothing planned"}`}
              onClick={() => onDay(date)}
              className="flex cursor-pointer flex-col items-center gap-1 rounded-r2 pt-2 pb-1.5 text-fg-muted transition-colors duration-(--control) ease-(--ease) hover:bg-hover aria-checked:bg-fill-dark aria-checked:text-on-dark"
            >
              <span className="text-[11.5px] opacity-80">{noon(date).toLocaleDateString(undefined, { weekday: "short" })}</span>
              <span className="text-[16px] leading-none font-semibold tabular-nums">{Number(date.slice(8))}</span>
              <span className={`size-1 rounded-full ${count ? "bg-current" : ""}`} />
            </button>
          ))}
        </div>
        {late.length > 0 && (
          <section aria-label="Overdue" className="mt-4 rounded-r2 bg-hover px-3 py-1">
            <ul className="m-0 list-none p-0">
              {late.map((t) => (
                <li key={t.id} className="flex min-h-11 items-center gap-3">
                  <Tick task={t} onToggle={onToggle} />
                  <Link href="/dashboard/todo" className="min-w-0 flex-1 py-1 text-[14.5px] leading-snug [overflow-wrap:anywhere] text-fg">
                    {t.title}
                  </Link>
                  <small className="shrink-0 text-[12.5px] text-overdue">Overdue · {noon(t.due_date!).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</small>
                </li>
              ))}
            </ul>
          </section>
        )}
        {rows.length > 0 ? (
          <ul className="m-0 mt-3 list-none p-0">
            {rows.map((r) => (
              <Row key={`${r.kind}:${r.id}`} row={r} onToggle={onToggle} />
            ))}
          </ul>
        ) : ready ? (
          <div className="flex flex-wrap items-center gap-3 pt-5 pb-1">
            <p className="m-0 flex-1 text-[14px] text-fg-subtle">{late.length ? "Nothing else planned today." : `Nothing planned ${name === "Today" || name === "Tomorrow" ? name.toLowerCase() : `on ${name}`}.`}</p>
            <button type="button" onClick={onAdd} className="chip cursor-pointer">
              <FA icon={faPlus} className="text-[11px]" /> Add a to-do
            </button>
          </div>
        ) : (
          <p className="m-0 pt-5 text-[14px] text-fg-subtle">Loading your day…</p>
        )}
      </CardContent>
    </Card>
  );
}
