import "server-only";
import { CUSTOM_WIDGET_LIMITS, guessWidget, type CustomWidget, type CustomWidgetInput, type WidgetFeed } from "@untitled/logic/customWidgets";
import { READY_WIDGETS } from "@untitled/logic/homeWidgets";
import { validTimeZone } from "@untitled/logic/youdo";
import { repairJsonStrings } from "@untitled/validation";
import { customWidgetSchema, widgetBlockSchema } from "@untitled/validation/customWidgets";
import * as repo from "../../repositories/customWidgets.repository";
import { ForbiddenError, NotFoundError, ServiceError, ValidationError } from "../../errors";
import { WIDGET_DESCRIBE_PROMPT } from "../ai/prompts/widgets";
import { underRateLimit } from "../ai/chat";
import { aiFor, write } from "../automation/run";
import { feedsFor } from "./feed";

/** The widgets a person puts together: keeping them, reading what they show, and turning a sentence into one. */

/** Saved widgets are checked again on the way out: one that no longer fits the rules is left out instead of breaking the others. */
const read = (rows: repo.WidgetRecord[]): CustomWidget[] =>
  rows.flatMap((r) => {
    const ok = customWidgetSchema.safeParse(r);
    return ok.success ? [{ id: r.id, ...ok.data }] : [];
  });

/** The person's widgets with what they show. A phone's home screen also asks for the ready-made ones (`home`). */
export async function data(userId: string, timeZone: string | null, home = false): Promise<WidgetFeed[]> {
  const own = read(await repo.list(userId));
  return feedsFor(userId, home ? [...READY_WIDGETS, ...own] : own, validTimeZone(timeZone));
}

/** What a widget would show, before it is saved. */
export async function preview(userId: string, input: CustomWidgetInput, timeZone?: string): Promise<WidgetFeed> {
  return (await feedsFor(userId, [{ id: "preview", ...input }], validTimeZone(timeZone)))[0]!;
}

export async function create(userId: string, input: CustomWidgetInput): Promise<{ id: string }> {
  const row = await repo.insert(userId, input, CUSTOM_WIDGET_LIMITS.total);
  if (!row) throw new ForbiddenError(`You can keep ${CUSTOM_WIDGET_LIMITS.total} widgets. Delete one you no longer need.`);
  return row;
}

const gone = () => new NotFoundError("That widget isn’t there any more.");
export async function update(userId: string, id: string, input: CustomWidgetInput): Promise<null> {
  if (!(await repo.update(userId, id, input))) throw gone();
  return null;
}
export async function remove(userId: string, id: string): Promise<null> {
  if (!(await repo.remove(userId, id))) throw gone();
  return null;
}

/** Reads the model's JSON, block by block: a block it got wrong is dropped, and null means nothing usable came back. */
export function readDescribed(reply: string): CustomWidgetInput | null {
  let raw: { title?: unknown; tint?: unknown; details?: unknown; blocks?: unknown };
  try {
    raw = JSON.parse(repairJsonStrings(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1))) as typeof raw;
  } catch {
    return null;
  }
  const blocks = (Array.isArray(raw.blocks) ? raw.blocks : []).map((b) => widgetBlockSchema.safeParse(b)).flatMap((r) => (r.success ? [r.data] : [])).slice(0, CUSTOM_WIDGET_LIMITS.blocks);
  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, CUSTOM_WIDGET_LIMITS.title) : "";
  const whole = customWidgetSchema.safeParse({ title: title || "My widget", tint: raw.tint, details: raw.details, blocks });
  if (whole.success) return whole.data;
  const plain = customWidgetSchema.safeParse({ title: title || "My widget", blocks });
  return plain.success ? plain.data : null;
}

/** A sentence, as the filled-in form. Nothing is saved. When the AI can't be used, the sentence is read by its plain words. */
export async function describe(userId: string, sentence: string): Promise<CustomWidgetInput> {
  if (!(await underRateLimit(userId))) throw new ServiceError(429, "Too many requests. Wait a moment and try again.");
  const guess = guessWidget(sentence);
  try {
    const ai = await aiFor(userId);
    const today = new Date().toISOString().slice(0, 10);
    const reply = await write(ai, [{ role: "system", content: `${WIDGET_DESCRIBE_PROMPT} Today is ${today}.` }, { role: "user", content: sentence }], false);
    const made = readDescribed(reply);
    if (made) return made;
  } catch (e) {
    if (!guess) throw e instanceof ServiceError ? e : new ServiceError(429, "The AI is busy. Try again in a moment, or build the widget yourself.");
  }
  if (!guess) throw new ValidationError("Say what it should show, such as “my next 2 meetings” or “to-dos due today”.");
  return guess;
}
