import "server-only";
import type { YouDo, YouDoInput, YouDoRun } from "@untitled/logic/youdo";
import { withOwner, withUser } from "../db/pool";

/**
 * YouDo automations and their runs. People may only read these tables (Row-Level Security), so reads run as the person and writes as the
 * owner, always with the user id in the condition. Rules and limits live in services/automation; the counted inserts below take the
 * limit as an argument because the count and the insert must happen in one locked transaction.
 */
type Row = Omit<YouDo, "last_run" | "time"> & { user_id: string; at_time: string; failures: number; seen_mail: string[] | null };
export type AutomationRow = Omit<Row, "at_time"> & { time: string };

const COLS = "id,user_id,title,instruction,trigger,repeat,weekday,month_day,at_time,time_zone,mail_match,reads,deliver,enabled,problem,chat_id,next_run_at,failures,seen_mail";
const RUN_COLS = "id,status,started_at,finished_at,summary,chat_id,note_id";
const read = ({ at_time, ...r }: Row): AutomationRow => ({ ...r, time: at_time });
const lockUser = "select pg_advisory_xact_lock(hashtextextended('automations:' || $1::text, 0))";

export const list = (userId: string) =>
  withUser(userId, async (c) => {
    const rows = (await c.query<Row>(`select ${COLS} from public.automations where user_id = $1 order by created_at`, [userId])).rows;
    const last = (await c.query<YouDoRun & { automation_id: string }>(`select distinct on (automation_id) automation_id,${RUN_COLS} from public.automation_runs where user_id = $1 and automation_id is not null order by automation_id, started_at desc`, [userId])).rows;
    return rows.map((r) => {
      const run = last.find((l) => l.automation_id === r.id);
      return { ...read(r), last_run: run ? (({ automation_id: _a, ...rest }) => rest)(run) : null };
    });
  });

export const get = (userId: string, id: string) =>
  withUser(userId, async (c) => {
    const row = (await c.query<Row>(`select ${COLS} from public.automations where id = $1 and user_id = $2`, [id, userId])).rows[0];
    return row ? read(row) : null;
  });

/** Runs that count against the month: finished ones and those under way. */
const COUNTED = "select count(*)::int as n from public.automation_runs where user_id = $1 and started_at >= $2 and status in ('running','done')";
export const runsSince = (userId: string, since: string) => withUser(userId, async (c) => (await c.query<{ n: number }>(COUNTED, [userId, since])).rows[0]!.n);

export const runsOf = (userId: string, id: string, limit: number) =>
  withUser(userId, async (c) => (await c.query<YouDoRun>(`select ${RUN_COLS} from public.automation_runs where user_id = $1 and automation_id = $2 order by started_at desc limit $3`, [userId, id, limit])).rows);

type Timing = { time_zone: string; next_run_at: string | null };
const values = (y: YouDoInput, t: Timing) => [y.title, y.instruction, y.trigger, y.repeat, y.weekday, y.month_day, y.time, t.time_zone, y.mail_match, y.reads, y.deliver, t.next_run_at];

/** Adds one, switched off when `running` are already on. Null when the person has `total` of them. */
export const insert = (userId: string, y: YouDoInput, t: Timing, max: { running: number; total: number }) =>
  withOwner(async (c) => {
    await c.query(lockUser, [userId]);
    const n = (await c.query<{ total: number; on: number }>(`select count(*)::int as total, count(*) filter (where enabled)::int as "on" from public.automations where user_id = $1`, [userId])).rows[0]!;
    if (n.total >= max.total) return null;
    const row = (
      await c.query<Row>(
        `insert into public.automations (title,instruction,trigger,repeat,weekday,month_day,at_time,time_zone,mail_match,reads,deliver,next_run_at,user_id,enabled)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning ${COLS}`,
        [...values(y, t), userId, n.on < max.running],
      )
    ).rows[0]!;
    return read(row);
  });

/** Saves a changed one. An email trigger starts afresh, so mail that was already there never sets it off. */
export const change = (userId: string, id: string, y: YouDoInput, t: Timing) =>
  withOwner(async (c) => {
    const { rowCount } = await c.query(
      `update public.automations set title=$1, instruction=$2, trigger=$3, repeat=$4, weekday=$5, month_day=$6, at_time=$7, time_zone=$8, mail_match=$9, reads=$10, deliver=$11,
       next_run_at=$12, problem='', failures=0, seen_mail=null, updated_at=now() where id=$13 and user_id=$14`,
      [...values(y, t), id, userId],
    );
    return rowCount === 1;
  });

/** Switches one on or off. False when `running` others are on already. */
export const setEnabled = (userId: string, id: string, on: boolean, next: string | null, running: number) =>
  withOwner(async (c) => {
    await c.query(lockUser, [userId]);
    if (on) {
      const n = (await c.query<{ n: number }>("select count(*)::int as n from public.automations where user_id = $1 and enabled and id <> $2", [userId, id])).rows[0]!.n;
      if (n >= running) return false;
    }
    await c.query("update public.automations set enabled=$3, next_run_at=$4, problem='', failures=0, seen_mail=null, updated_at=now() where id=$1 and user_id=$2", [id, userId, on, next]);
    return true;
  });

export const remove = (userId: string, id: string) => withOwner(async (c) => (await c.query("delete from public.automations where id = $1 and user_id = $2", [id, userId])).rowCount === 1);

/* ---------- running ---------- */

/** Takes up to `limit` that are due, so that no other worker takes them too. One left behind by a crash is free again after 15 minutes. */
export const claimDue = (limit: number) =>
  withOwner(async (c) => {
    const { rows } = await c.query<Row>(
      `update public.automations set claimed_at = now() where id in (
         select id from public.automations where enabled and next_run_at <= now() and (claimed_at is null or claimed_at < now() - interval '15 minutes')
         order by next_run_at limit $1 for update skip locked) returning ${COLS}`,
      [limit],
    );
    return rows.map(read);
  });

/** Sets when it comes round again and lets go of it. Only while it is still on: switching it off during a run stands. */
export const release = (userId: string, id: string, next: string | null, failures: number, seenMail?: string[]) =>
  withOwner(async (c) => {
    await c.query("update public.automations set claimed_at = null, next_run_at = case when enabled then $3 else next_run_at end, failures = $4, seen_mail = coalesce($5, seen_mail) where id = $1 and user_id = $2", [id, userId, next, failures, seenMail ?? null]);
  });

export const stop = (userId: string, id: string, problem: string) =>
  withOwner(async (c) => void (await c.query("update public.automations set enabled = false, claimed_at = null, problem = $3 where id = $1 and user_id = $2", [id, userId, problem.slice(0, 300)])));

export const setChat = (userId: string, id: string, chatId: string) =>
  withOwner(async (c) => void (await c.query("update public.automations set chat_id = $3 where id = $1 and user_id = $2", [id, userId, chatId])));

/** Starts a run, or null when the month's runs are used up or this one is already running. */
export const startRun = (userId: string, automationId: string, since: string, max: number) =>
  withOwner(async (c) => {
    await c.query(lockUser, [userId]);
    // A run that never finished (the server stopped) doesn't count for ever.
    await c.query("update public.automation_runs set status = 'failed', summary = 'It was interrupted.', finished_at = now() where user_id = $1 and status = 'running' and started_at < now() - interval '15 minutes'", [userId]);
    if ((await c.query("select 1 from public.automation_runs where automation_id = $1 and status = 'running'", [automationId])).rowCount) return "busy" as const;
    if ((await c.query<{ n: number }>(COUNTED, [userId, since])).rows[0]!.n >= max) return "used_up" as const;
    const id = (await c.query<{ id: string }>("insert into public.automation_runs (user_id, automation_id) values ($1, $2) returning id", [userId, automationId])).rows[0]!.id;
    return { id };
  });

export const finishRun = (userId: string, runId: string, r: Pick<YouDoRun, "status" | "summary"> & { chat_id?: string | null; note_id?: string | null }) =>
  withOwner(async (c) => {
    const { rows } = await c.query<YouDoRun>(
      `update public.automation_runs set status=$3, summary=$4, chat_id=$5, note_id=$6, finished_at=now() where id=$1 and user_id=$2 returning ${RUN_COLS}`,
      [runId, userId, r.status, r.summary.slice(0, 300), r.chat_id ?? null, r.note_id ?? null],
    );
    return rows[0]!;
  });

/** Notes something that didn't run at all (too late, no runs left). */
export const noteSkipped = (userId: string, automationId: string, summary: string) =>
  withOwner(async (c) => void (await c.query("insert into public.automation_runs (user_id, automation_id, status, summary, finished_at) values ($1,$2,'skipped',$3,now())", [userId, automationId, summary])));
