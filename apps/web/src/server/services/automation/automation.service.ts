import "server-only";
import { monthBounds, nextRun, validTimeZone, YOUDO_LIMITS, type YouDo, type YouDoInput, type YouDoOverview } from "@untitled/logic/youdo";
import * as repo from "../../repositories/automations.repository";
import { ForbiddenError, NotFoundError, ServiceError, ValidationError } from "../../errors";
import { composioStatus } from "../composio";
import { underLimit } from "../../rateLimit";
import { runNow } from "./run";

/** YouDo: what a person can do with their automations. How one runs is in run.ts. */
const EMAIL_FIRST_CHECK_MS = 60_000;

const TOO_MANY_ON = `${YOUDO_LIMITS.running} YouDos can run at the same time. Pause one first.`;

const appOn = async (userId: string, app: "gmail" | "googlecalendar") => Boolean((await composioStatus(userId).catch(() => null))?.apps.some((a) => a.app === app && a.state === "connected"));

const nextFor = (y: YouDoInput, zone: string) => new Date(y.trigger === "email" ? Date.now() + EMAIL_FIRST_CHECK_MS : nextRun(y, zone)).toISOString();

async function checked(userId: string, y: YouDoInput): Promise<YouDoInput> {
  if (y.trigger !== "email") return { ...y, mail_match: "" };
  if (!(await appOn(userId, "gmail"))) throw new ValidationError("Connect Gmail in Settings → Composio first, so Naazhi can notice new email.");
  // It can't act on an email it may not see; the form says that it reads sender and subject.
  return { ...y, reads: y.reads.includes("mail") ? y.reads : [...y.reads, "mail"] };
}

export async function overview(userId: string): Promise<YouDoOverview> {
  const { start, end } = monthBounds();
  const [items, runs, mail] = await Promise.all([repo.list(userId), repo.runsSince(userId, start), appOn(userId, "gmail")]);
  return {
    items: items.map(({ user_id: _u, failures: _f, seen_mail: _s, ...y }) => y satisfies YouDo),
    usage: { running: items.filter((i) => i.enabled).length, max_running: YOUDO_LIMITS.running, runs, max_runs: YOUDO_LIMITS.runsPerMonth, resets_at: end },
    mail,
  };
}

export async function create(userId: string, input: YouDoInput, timeZone?: string) {
  const y = await checked(userId, input);
  const zone = validTimeZone(timeZone);
  const row = await repo.insert(userId, y, { time_zone: zone, next_run_at: nextFor(y, zone) }, YOUDO_LIMITS);
  if (!row) throw new ForbiddenError(`You can keep ${YOUDO_LIMITS.total} YouDos. Delete one you no longer need.`);
  return { id: row.id, enabled: row.enabled };
}

export async function update(userId: string, id: string, patch: { enabled?: boolean; change?: YouDoInput; time_zone?: string }) {
  const row = await repo.get(userId, id);
  if (!row) throw new NotFoundError("That YouDo isn’t there any more.");
  const zone = patch.time_zone ? validTimeZone(patch.time_zone) : row.time_zone;
  const y = patch.change ? await checked(userId, patch.change) : row;
  if (patch.change) await repo.change(userId, id, y, { time_zone: zone, next_run_at: nextFor(y, zone) });
  if (patch.enabled !== undefined && patch.enabled !== row.enabled) {
    if (!(await repo.setEnabled(userId, id, patch.enabled, patch.enabled ? nextFor(y, zone) : null, YOUDO_LIMITS.running))) throw new ForbiddenError(TOO_MANY_ON);
  }
}

export async function remove(userId: string, id: string) {
  if (!(await repo.remove(userId, id))) throw new NotFoundError("That YouDo isn’t there any more.");
}

export const runs = (userId: string, id: string) => repo.runsOf(userId, id, 20);

/** Runs one now, whatever its schedule says. Counts as one of the month's runs, and its next set time stays. */
export async function run(userId: string, id: string) {
  const row = await repo.get(userId, id);
  if (!row) throw new NotFoundError("That YouDo isn’t there any more.");
  if (!(await underLimit(`youdo:${userId}`, 12, 3600))) throw new ServiceError(429, "That’s a lot of runs in a row. Try again in a while.");
  return runNow(row);
}
