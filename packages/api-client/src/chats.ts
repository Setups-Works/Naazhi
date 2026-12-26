import type { Http } from "./sharedJournals";

/**
 * Copies a chat with its files; with `upTo` (a message id) the copy is a sub chat that ends there. `missing` files couldn't come along.
 */
export async function copyChat(http: Http, id: string, upTo?: string) {
  const res = await http.post<{ data: { id: string; missing: number } }>(`/api/v1/chats/${id}/copy`, upTo ? { upTo } : {});
  return res.data;
}
