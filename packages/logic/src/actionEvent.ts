/**
 * Turns a finished request to our own API into an analytics event, so every action (web, desktop and phone) is counted from one place.
 * Only the route's fixed words, the table name and the operation are ever read: never ids, values, file names or text.
 */
export type ApiCall = { method: string; path: string; body?: unknown; ok: boolean; status: number };
export type ActionEvent = { name: string; params: Record<string, string | number> };

/** The fixed folder names under /api/v1. Anything else in a path (ids, tokens, file names) is dropped. */
const WORDS = new Set(
  "account actions admin ai ai-key all apply attachments authorize billing calendar cancel campaigns chat chatgpt chats checkout complete composio confirm connections continue conversation country days db desktop-auth desktop-link devices enable entries feeds health import integrations invites invoices items journal key link members memory note notes notifications notion pages pause plan poll preferences read read-all refresh remove resume rss settings share shared-chats shared-journal-invites shared-journals sign start status storage targets tasks topup unsubscribe web zoho".split(" "),
);
/** Housekeeping the app does by itself, not something a person did. */
const SKIP = /^\/?api\/v1\/(visits|acquisition|realtime|auth-config|storage\/sign|desktop-auth)(\/|$|\?)/;
const TABLE = /^[a-z_]{1,32}$/;
const DB_OPS = new Set(["insert", "update", "upsert", "delete"]);

function fromDb(body: unknown): { area: string; action: string } | null {
  let spec = body;
  if (typeof spec === "string") {
    try {
      spec = JSON.parse(spec);
    } catch {
      return null;
    }
  }
  const { table, op } = (spec ?? {}) as { table?: unknown; op?: unknown };
  return typeof table === "string" && TABLE.test(table) && typeof op === "string" && DB_OPS.has(op) ? { area: table, action: op } : null;
}

export function actionEvent(call: ApiCall): ActionEvent | null {
  const method = call.method.toUpperCase();
  const at = call.path.indexOf("/api/v1/");
  if (method === "GET" || method === "HEAD" || at < 0) return null;
  const path = call.path.slice(at).split("?")[0]!;
  if (SKIP.test(path)) return null;
  const words = path.slice("/api/v1/".length).split("/");

  let area: string;
  let action: string;
  if (words[0] === "db") {
    const db = fromDb(call.body);
    if (!db) return null; // a read
    ({ area, action } = db);
  } else if (words[0] === "storage" && words[1] === "o") {
    area = "file";
    action = "upload";
  } else {
    const known = words.filter((w) => WORDS.has(w)).slice(0, 3);
    if (!known.length) return null;
    area = known[0]!;
    action = [method === "PATCH" || method === "PUT" ? "update" : method === "DELETE" ? "delete" : "", ...known.slice(1)].filter(Boolean).join("_") || "create";
  }
  // Firebase allows 40 characters of letters, digits and underscores.
  const name = `${area}_${action}`.replace(/-/g, "_").slice(0, 40);
  return call.ok ? { name, params: { area } } : { name: "action_failed", params: { area, action: name, status: call.status } };
}

/** Reports calls through `send`, at most once per name every `quietMs`, so autosave does not count one edit a hundred times. */
export function actionReporter(send: (event: ActionEvent) => void, quietMs = 30_000, now: () => number = Date.now) {
  const last = new Map<string, number>();
  return (call: ApiCall) => {
    const event = actionEvent(call);
    if (!event) return;
    const key = event.name === "action_failed" ? `failed:${event.params.action}` : event.name;
    const t = now();
    if (t - (last.get(key) ?? -Infinity) < quietMs) return;
    last.set(key, t);
    send(event);
  };
}
