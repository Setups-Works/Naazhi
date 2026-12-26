import "server-only";
import { EMPTY_YOUDO, type YouDoInput } from "@untitled/logic/youdo";
import { repairJsonStrings } from "@untitled/validation";
import { youDoInputSchema } from "@untitled/validation/youdo";
import { ServiceError } from "../../errors";
import { YOUDO_DESCRIBE_PROMPT } from "../ai/prompts/youdo";
import { underRateLimit } from "../ai/chat";
import { aiFor, write } from "./run";

/** Reads the model's JSON. Whatever it got wrong falls back to the form's own start value, since the person checks it anyway. */
export function readDescribed(reply: string, sentence: string): YouDoInput {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(repairJsonStrings(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1))) as Record<string, unknown>;
  } catch {
    /* the sentence itself still becomes the instruction */
  }
  const out: Record<string, unknown> = { ...EMPTY_YOUDO, title: "New YouDo", instruction: sentence };
  for (const [name, field] of Object.entries(youDoInputSchema.shape)) {
    const r = field.safeParse(raw[name]);
    if (raw[name] !== undefined && r.success) out[name] = r.data;
  }
  return youDoInputSchema.parse(out);
}

/** A sentence, as the filled-in form. Nothing is saved. */
export async function describe(userId: string, sentence: string): Promise<YouDoInput> {
  if (!(await underRateLimit(userId))) throw new ServiceError(429, "Too many requests. Wait a moment and try again.");
  const ai = await aiFor(userId);
  const reply = await write(ai, [{ role: "system", content: YOUDO_DESCRIBE_PROMPT }, { role: "user", content: sentence }], false).catch((e: unknown) => {
    throw e instanceof ServiceError ? e : new ServiceError(429, "The AI is busy. Try again in a moment, or set it up yourself with New YouDo.");
  });
  return readDescribed(reply, sentence);
}
