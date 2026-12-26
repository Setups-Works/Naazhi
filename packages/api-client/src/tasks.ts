import type { Http } from "./sharedJournals";

/**
 * Tick or untick a to-do. The server creates the next one of a repeating to-do in the same step. `today` is the person's own calendar
 * day (YYYY-MM-DD); `archive` puts a finished to-do straight into the archive.
 */
export async function completeTask(http: Http, id: string, input: { done: boolean; today: string; archive?: boolean }) {
  const res = await http.post<{ data: { done: boolean; next: { id: string; due_date: string } | null } }>(`/api/v1/tasks/${id}/complete`, input);
  return res.data;
}

/** Give a to-do another day (YYYY-MM-DD). */
export const moveTask = (http: Http, id: string, day: string) => http.patch<{ data: unknown }>(`/api/v1/tasks/${id}`, { due_date: day });
