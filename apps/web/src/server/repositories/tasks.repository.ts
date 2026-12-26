import "server-only";
import type { PoolClient } from "pg";
import type { userDb } from "../db/builders";

type Db = ReturnType<typeof userDb>;

export async function createTask(
  db: Db,
  input: { title: string; description: string; due_date: string | null; recurrence?: string | null; remind_time?: string | null },
) {
  const { data, error } = await db.from("tasks").insert(input).select("id").single();
  if (error || !data) throw new Error("Could not create to-do");
  return data as { id: string };
}

type NewTask = { title: string; description: string; due_date: string | null; recurrence: string | null; remind_time: string | null };

/** Many to-dos in one statement, so either all of them exist afterwards or none. Returns their ids in the order given. */
export async function createTasks(db: Db, rows: NewTask[]): Promise<string[]> {
  const { data, error } = await db.from("tasks").insert(rows).select("id");
  if (error || !data) throw new Error("Could not create to-dos");
  return (data as { id: string }[]).map((r) => r.id);
}

/* ---- completing a to-do: these run inside one transaction as the signed-in person (withUser), so row-level security applies ---- */

export type TaskRow = {
  id: string;
  title: string;
  description: string;
  priority: number;
  list_id: string | null;
  parent_id: string | null;
  due_date: string | null;
  done: boolean;
  recurrence: string | null;
  remind_time: string | null;
  repeat_due: string | null;
  repeat_day: number | null;
};
const ROW = "id, title, description, priority, list_id, parent_id, due_date, done, recurrence, remind_time, repeat_due, repeat_day";

/** Reads a to-do and holds it until the transaction ends, so two completions of the same one run one after the other. */
export async function lockTask(c: PoolClient, id: string): Promise<TaskRow | null> {
  return (await c.query<TaskRow>(`select ${ROW} from public.tasks where id = $1 for update`, [id])).rows[0] ?? null;
}

export async function markDone(c: PoolClient, id: string, done: boolean, archive: boolean) {
  await c.query(
    "update public.tasks set done = $2, done_at = case when $2 then now() end, archived = archived or ($2 and $3) where id = $1",
    [id, done, archive],
  );
}

/** Creates the next to-do of a series with fresh copies of its sub-tasks. Returns null when it exists already. */
export async function createNextOccurrence(c: PoolClient, t: TaskRow, due: string, day: number): Promise<{ id: string } | null> {
  const { rows } = await c.query<{ id: string }>(
    `insert into public.tasks (title, description, priority, list_id, parent_id, recurrence, remind_time, due_date, repeat_of, repeat_due, repeat_day)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $8, $10)
     on conflict (user_id, repeat_of) where repeat_of is not null do nothing
     returning id`,
    [t.title, t.description, t.priority, t.list_id, t.parent_id, t.recurrence, t.remind_time, due, t.id, day],
  );
  if (!rows[0]) return null;
  await c.query(
    `insert into public.tasks (title, description, priority, list_id, parent_id, due_date)
     select title, description, priority, list_id, $2, case when due_date is not null then $3::date end from public.tasks
     where parent_id = $1 and not cancelled and not archived order by created_at`,
    [t.id, rows[0].id, due], // a dated step moves with its to-do
  );
  return rows[0];
}

/** Takes the next to-do of a series back, but only while the person hasn't touched it (edited, moved, finished or started on it). */
export async function removeUntouchedNext(c: PoolClient, t: TaskRow): Promise<boolean> {
  const { rowCount } = await c.query(
    `delete from public.tasks n
     where n.repeat_of = $1 and not n.done and not n.cancelled and not n.archived
       and n.due_date = n.repeat_due and n.title = $2 and n.description = $3 and n.priority = $4
       and n.list_id is not distinct from $5 and n.recurrence is not distinct from $6 and n.remind_time is not distinct from $7::time
       and not exists (select 1 from public.tasks s where s.parent_id = n.id and s.done)`,
    [t.id, t.title, t.description, t.priority, t.list_id, t.recurrence, t.remind_time],
  );
  return Boolean(rowCount);
}
