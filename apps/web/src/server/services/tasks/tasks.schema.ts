import { z } from "zod";

export const completeInput = z.object({
  done: z.boolean(),
  /** The person's own calendar day: the next to-do of a series falls after it. */
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Put a finished to-do straight into the archive ("Archive completed tasks" in Settings). */
  archive: z.boolean().optional(),
});
export type CompleteInput = z.infer<typeof completeInput>;
