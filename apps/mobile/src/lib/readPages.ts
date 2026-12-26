import type { ListResponse } from "@untitled/types";

import { api } from "./api";

/** The most rows a REST list returns at once. */
const PAGE = 500;

/** Every row of a REST list, page by page. `path` may already carry filters ("/api/v1/tasks?done=false"). */
export async function readPages<T extends { id: string }>(path: string): Promise<T[]> {
  // By id: a row added or changed between two pages can move, and must not appear twice.
  const rows = new Map<string, T>();
  for (let offset = 0; ; offset += PAGE) {
    const { data } = await api.get<ListResponse<T>>(`${path}${path.includes("?") ? "&" : "?"}limit=${PAGE}&offset=${offset}`);
    for (const row of data) rows.set(row.id, row);
    if (data.length < PAGE) return [...rows.values()];
  }
}
