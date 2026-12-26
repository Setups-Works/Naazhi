import type { YouDoRun } from "@untitled/logic/youdo";

/** Where a run's result is, on the web. */
export const resultHref = (r: Pick<YouDoRun, "chat_id" | "note_id">) =>
  r.chat_id ? `/dashboard/chat?c=${encodeURIComponent(r.chat_id)}` : r.note_id ? `/dashboard/notes?note=${encodeURIComponent(r.note_id)}` : null;
