import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool, withUser } from "../../src/server/db/pool";
import { NotFoundError } from "../../src/server/errors";
import { setTaskDone } from "../../src/server/services/tasks/tasks.service";

/** Finishing to-dos against the real PostgreSQL with Row-Level Security. Run with `corepack pnpm test:db`. */
const run = Date.now().toString(36);
const user = { a: "", b: "" };

beforeAll(async () => {
  for (const tag of ["a", "b"] as const) {
    const { rows } = await pool().query<{ id: string }>("insert into auth.users (name, email) values ($1, $2) returning id", [
      `task ${tag}`,
      `task-${tag}-${run}@example.test`,
    ]);
    user[tag] = rows[0].id;
  }
});
afterAll(async () => {
  await pool().query("delete from auth.users where id = any($1)", [[user.a, user.b]]);
  await pool().end();
});

type Row = { id: string; title: string; due_date: string; done: boolean; archived: boolean; parent_id: string | null; remind_time: string | null };

const add = async (values: Record<string, unknown>) => {
  const cols = Object.keys(values);
  const { rows } = await withUser(user.a, (c) =>
    c.query<{ id: string }>(
      `insert into public.tasks (${cols.join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")}) returning id`,
      Object.values(values),
    ),
  );
  return rows[0].id;
};

const titled = async (title: string) =>
  (
    await pool().query<Row>(
      `select id, title, due_date::text as due_date, done, archived, parent_id, remind_time::text as remind_time
       from public.tasks where user_id = $1 and title = $2 order by due_date`,
      [user.a, title],
    )
  ).rows;

describe("setTaskDone", () => {
  it("creates the next one of a repeating to-do once, however often it is asked", async () => {
    const id = await add({ title: "water plants", due_date: "2026-12-25", recurrence: "daily", remind_time: "09:00" });
    const input = { done: true, today: "2026-12-25" };
    const results = await Promise.all([setTaskDone(user.a, id, input), setTaskDone(user.a, id, input), setTaskDone(user.a, id, input)]);
    expect(results.filter((r) => r.next)).toHaveLength(1);
    const rows = await titled("water plants");
    expect(rows.map((r) => [r.due_date, r.done])).toEqual([
      ["2026-12-25", true],
      ["2026-12-26", false],
    ]);
    expect(rows[1].remind_time).toBe("09:00:00");
  });

  it("takes the untouched next one back when the tick is undone", async () => {
    const id = await add({ title: "stretch", due_date: "2026-12-25", recurrence: "daily" });
    await setTaskDone(user.a, id, { done: true, today: "2026-12-25" });
    await setTaskDone(user.a, id, { done: false, today: "2026-12-25" });
    expect(await titled("stretch")).toHaveLength(1);
    await setTaskDone(user.a, id, { done: true, today: "2026-12-25" });
    expect(await titled("stretch")).toHaveLength(2);
  });

  it("keeps a month-end day through a shorter month", async () => {
    let id = await add({ title: "pay rent", due_date: "2027-01-31", recurrence: "monthly" });
    const dates: string[] = [];
    for (const today of ["2027-01-31", "2027-02-28", "2027-03-31"]) {
      const { next } = await setTaskDone(user.a, id, { done: true, today });
      dates.push(next!.due_date);
      id = next!.id;
    }
    expect(dates).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("carries the sub-tasks over, unticked", async () => {
    const id = await add({ title: "weekly review", due_date: "2026-12-25", recurrence: "weekly" });
    await add({ title: "clear inbox", parent_id: id, done: true });
    const { next } = await setTaskDone(user.a, id, { done: true, today: "2026-12-25" });
    const subs = await titled("clear inbox");
    expect(subs.map((s) => s.parent_id).sort()).toEqual([id, next!.id].sort());
    expect(subs.find((s) => s.parent_id === next!.id)?.done).toBe(false);
  });

  it("archives when asked, and creates nothing for a one-off", async () => {
    const id = await add({ title: "buy milk", due_date: "2026-12-25" });
    expect(await setTaskDone(user.a, id, { done: true, today: "2026-12-25", archive: true })).toEqual({ done: true, next: null });
    expect(await titled("buy milk")).toMatchObject([{ done: true, archived: true }]);
  });

  it("does not let anyone finish somebody else's to-do", async () => {
    const id = await add({ title: "private", due_date: "2026-12-25", recurrence: "daily" });
    await expect(setTaskDone(user.b, id, { done: true, today: "2026-12-25" })).rejects.toBeInstanceOf(NotFoundError);
    expect(await titled("private")).toMatchObject([{ done: false }]);
  });
});
