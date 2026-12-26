import type { ApiClient } from "./client";

/** The most rows /api/v1/db returns at once. */
const PAGE = 5000;

/** Every row of one of the person's own tables, page by page, for exports. Ordered by id so no row is skipped or repeated. */
export async function readAll(sb: ApiClient, table: string, columns = "*", opts: { skipTrash?: boolean } = {}): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select(columns);
    if (opts.skipTrash) q = q.is("deleted_at", null);
    const { data, error } = await q.order("id").range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}
