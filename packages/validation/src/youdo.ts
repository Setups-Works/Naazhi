import { z } from "zod";
import { YOUDO_DAYS, YOUDO_LIMITS, YOUDO_READS, YOUDO_REPEATS, type YouDoRead } from "@untitled/logic/youdo";

const READ_IDS = YOUDO_READS.map((r) => r.id) as [YouDoRead, ...YouDoRead[]];

/** One automation, as the form, the chat card and the API send it. The same rules for all three. */
const shape = {
  title: z.string().trim().min(1, "Give it a name.").max(YOUDO_LIMITS.title, "Use a shorter name."),
  instruction: z.string().trim().min(1, "Say what Naazhi should do.").max(YOUDO_LIMITS.instruction, "Use fewer words to say what to do."),
  trigger: z.enum(["schedule", "email"]).default("schedule"),
  repeat: z.enum(YOUDO_REPEATS).default("daily"),
  weekday: z.enum(YOUDO_DAYS).nullish().transform((v) => v ?? null),
  month_day: z.number().int().min(1).max(31).nullish().transform((v) => v ?? null),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.").default("08:00"),
  mail_match: z.string().trim().max(100, "Use fewer words to look for.").default(""),
  reads: z.array(z.enum(READ_IDS)).max(READ_IDS.length).default([]).transform((r) => [...new Set(r)]),
  deliver: z.enum(["chat", "note"]).default("chat"),
};
export const youDoInputSchema = z.object(shape);
/** The draft an assistant writes in chat. */
export const youDoDraftSchema = z.object({ kind: z.literal("youdo"), ...shape });

const timeZone = z.string().max(64).optional();
export const youDoCreateSchema = youDoInputSchema.extend({ time_zone: timeZone });
export const youDoPatchSchema = z.object({ enabled: z.boolean().optional(), change: youDoInputSchema.optional(), time_zone: timeZone }).refine((p) => p.enabled !== undefined || p.change, "Nothing to change.");
export const youDoDescribeSchema = z.object({ text: z.string().trim().min(3, "Say what Naazhi should do and when.").max(1000) });
