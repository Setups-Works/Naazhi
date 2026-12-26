import { api } from "@/lib/api";

type Filter = { column: string; op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "ilike" | "in" | "is"; value: unknown; not?: boolean };
type Spec = {
  table: string;
  op: "select" | "insert" | "update" | "delete" | "upsert";
  columns?: string;
  returning?: string | null;
  values?: Record<string, unknown> | Record<string, unknown>[];
  filters?: Filter[];
  order?: { column: string; ascending: boolean }[];
  limit?: number;
  range?: [number, number];
  single?: "single" | "maybe";
  /** For `upsert`: the columns that identify a row, for example "user_id,calendar_id,external_id". */
  onConflict?: string;
};
type Result<T> = { data: T | null; count: number | null; error: { message: string; code?: string } | null };

/** The same allow-listed, row-level-security-protected query door the web chat uses (POST /api/v1/db). */
export async function dbQuery<T>(spec: Spec): Promise<T | null> {
  const res = await api.post<Result<T>>("/api/v1/db", { filters: [], or: [], order: [], ...spec });
  if (res.error) throw new Error(res.error.message);
  return res.data;
}
