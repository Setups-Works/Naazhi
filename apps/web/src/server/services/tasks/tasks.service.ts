import "server-only";
import { dayOf, nextDue } from "../../../lib/tasks";
import { withUser } from "../../db/pool";
import { NotFoundError } from "../../errors";
import { createNextOccurrence, lockTask, markDone, removeUntouchedNext } from "../../repositories/tasks.repository";
import type { CompleteInput } from "./tasks.schema";

/**
 * Ticks or unticks a to-do. Finishing a repeating one creates the next one in the same transaction, so a series can neither stop
 * (finished, but the next was never created) nor double (two taps, two devices). Unticking takes the next one back if the person hasn't
 * touched it. Asking for the state it is already in changes nothing. `next` is the to-do that was created, if any.
 */
export async function setTaskDone(userId: string, id: string, input: CompleteInput): Promise<{ done: boolean; next: { id: string; due_date: string } | null }> {
  return withUser(userId, async (c) => {
    const t = await lockTask(c, id);
    if (!t) throw new NotFoundError("That to-do isn’t there any more.");
    if (t.done === input.done) return { done: t.done, next: null };
    await markDone(c, id, input.done, input.archive === true);
    if (!t.recurrence || !t.due_date) return { done: input.done, next: null };
    if (!input.done) {
      await removeUntouchedNext(c, t);
      return { done: false, next: null };
    }
    // A date the person moved by hand starts the series again from its own day of the month.
    const day = t.repeat_day && t.repeat_due === t.due_date ? t.repeat_day : dayOf(t.due_date);
    const due = nextDue(t.due_date, t.recurrence, input.today, day);
    const next = await createNextOccurrence(c, t, due, day);
    return { done: true, next: next ? { id: next.id, due_date: due } : null };
  });
}
