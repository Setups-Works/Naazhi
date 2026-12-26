import "server-only";
import type { PoolClient } from "pg";
import type { CustomWidgetInput } from "@untitled/logic/customWidgets";
import { withOwner, withUser } from "../db/pool";

/**
 * Widgets people put together, and the few rows each block shows. People may only read the widgets table (Row-Level Security): reads run
 * as the person and writes as the owner, always with the user id in the condition. The items are read as the person, straight from
 * their own tables, with only the columns a widget draws.
 */
export type WidgetRecord = Omit<CustomWidgetInput, "blocks"> & { id: string; blocks: unknown };
const COLS = "id,title,tint,details,blocks";

export const list = (userId: string) =>
  withUser(userId, async (c) => (await c.query<WidgetRecord>(`select ${COLS} from public.custom_widgets where user_id = $1 order by created_at, id`, [userId])).rows);

/** Adds one, or null when the person has `max` of them. Counted and added under one lock, so two devices can't both take the last place. */
export const insert = (userId: string, w: CustomWidgetInput, max: number) =>
  withOwner(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtextextended('custom_widgets:' || $1::text, 0))", [userId]);
    const n = (await c.query<{ n: number }>("select count(*)::int as n from public.custom_widgets where user_id = $1", [userId])).rows[0]!.n;
    if (n >= max) return null;
    return (await c.query<{ id: string }>("insert into public.custom_widgets (user_id,title,tint,details,blocks) values ($1,$2,$3,$4,$5::jsonb) returning id", [userId, w.title, w.tint, w.details, JSON.stringify(w.blocks)])).rows[0]!;
  });

export const update = (userId: string, id: string, w: CustomWidgetInput) =>
  withOwner(async (c) => (await c.query("update public.custom_widgets set title=$3, tint=$4, details=$5, blocks=$6::jsonb, updated_at=now() where id=$1 and user_id=$2", [id, userId, w.title, w.tint, w.details, JSON.stringify(w.blocks)])).rowCount === 1);

export const remove = (userId: string, id: string) => withOwner(async (c) => (await c.query("delete from public.custom_widgets where id = $1 and user_id = $2", [id, userId])).rowCount === 1);

/* ---------- the items ---------- */

type Find = { match: string; limit: number };
/** The words a person typed, as a safe "contains" pattern. */
const like = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;
const rows = <T extends object>(userId: string, sql: string, values: unknown[]) => withUser(userId, async (c: PoolClient) => (await c.query<T>(sql, values)).rows);

/** Timestamps come back as text (db/pool.ts). */
export type EventRow = { id: string; title: string; location: string | null; start_at: string; end_at: string | null; all_day: boolean; google_id: string | null };
/** Events that aren't over, soonest first. One that lasts all day ends at the end of its last day, so a day's slack is left for the caller. */
export const events = (userId: string, f: Find) =>
  rows<EventRow>(
    userId,
    `select id, title, location, start_at, end_at, all_day, case when calendar_id = 'google' then external_id end as google_id from public.calendar_events
     where user_id = $1 and coalesce(end_at, start_at) > now() - (case when all_day then interval '1 day' else interval '0' end) and (title ilike $2 or coalesce(location,'') ilike $2)
     order by start_at, id limit $3`,
    [userId, like(f.match), f.limit],
  );

export type TaskRow = { id: string; title: string; due_date: string | null; remind_time: string | null };
/** Open to-dos (not sub-tasks), soonest due first; `until` leaves out later ones and the ones without a date. */
export const tasks = (userId: string, f: Find & { until: string | null }) =>
  rows<TaskRow>(
    userId,
    `select id, title, due_date::text as due_date, to_char(remind_time,'HH24:MI') as remind_time from public.tasks
     where user_id = $1 and not done and not cancelled and not archived and parent_id is null and title ilike $2 and ($3::date is null or due_date <= $3::date)
     order by due_date nulls last, remind_time nulls last, priority, created_at desc limit $4`,
    [userId, like(f.match), f.until, f.limit],
  );

export type TextRow = { id: string; title: string; body: string };
export const notes = (userId: string, f: Find & { pinned: boolean }) =>
  rows<TextRow>(userId, `select id, title, left(body, 600) as body from public.notes where user_id = $1 and deleted_at is null and (not $3 or pinned) and (title ilike $2 or body ilike $2) order by updated_at desc limit $4`, [userId, like(f.match), f.pinned, f.limit]);

export type EntryRow = { id: string; entry_date: string; body: string };
/** `onDay` (MM-DD) keeps entries of that day in earlier years. */
export const entries = (userId: string, f: Find & { onDay: string | null; today: string }) =>
  rows<EntryRow>(
    userId,
    `select id, entry_date::text as entry_date, left(body, 600) as body from public.journal_entries
     where user_id = $1 and body ilike $2 and btrim(body) <> '' and ($3::text is null or (to_char(entry_date,'MM-DD') = $3 and entry_date < $4::date)) order by entry_date desc, created_at desc limit $5`,
    [userId, like(f.match), f.onDay, f.today, f.limit],
  );
export const entryDays = (userId: string, limit: number) =>
  rows<{ day: string }>(userId, "select distinct entry_date::text as day from public.journal_entries where user_id = $1 order by day desc limit $2", [userId, limit]).then((r) => r.map((x) => x.day));

export const chats = (userId: string, f: Find & { pinned: boolean }) =>
  rows<{ id: string; title: string; updated_at: string }>(userId, "select id, title, updated_at from public.chats where user_id = $1 and parent_id is null and (not $3 or pinned) and title ilike $2 order by updated_at desc limit $4", [userId, like(f.match), f.pinned, f.limit]);
