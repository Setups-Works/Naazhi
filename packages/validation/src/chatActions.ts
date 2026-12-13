import { z } from "zod";
import { composioShowSchema, COMPOSIO_DRAFT_KINDS, describeComposioDraft, gcalEventSchema, gmailSendSchema } from "./composioActions";

// The Gmail and Google Calendar blocks (Google sign-in) live in their own file; they are part of the schemas below.
export * from "./composioActions";

/** The Zoho services a card can show. The same list is in apps/web/src/lib/zoho (a unit test keeps the two equal). */
export const ZOHO_SERVICE_IDS = ["mail", "calendar", "cliq", "workdrive", "projects", "sign", "crm", "books", "billing", "expense", "desk", "people", "recruit"] as const;

/** A time of day on the person's own clock, "HH:MM". */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const recurrenceRule = z.string().regex(/^(daily|weekdays|weekly|biweekly|monthly|yearly|nth:([1-4]|last):(sun|mon|tue|wed|thu|fri|sat))$/);
/** What a change draft can point at. A to-do or note is found by words (`match`); a journal entry by its day (`match` is a date). */
export const CHANGE_TARGETS = ["task", "note", "journal"] as const;
const target = z.enum(CHANGE_TARGETS);
/** A short label a journal draft uses to point at a to-do or note draft from the same reply (see `[[text|ref]]` below). */
const ref = z
  .string()
  .regex(/^[a-z0-9]{1,12}$/i)
  .transform((r) => r.toLowerCase()) // models write "A1" as often as "a1"; markers and refs are compared in lower case
  .optional();

export const chatActionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("note"), title: z.string().trim().min(1).max(200), body: z.string().max(10_000), ref }),
  z.object({ kind: z.literal("journal"), body: z.string().min(1).max(10_000), entry_date: date }),
  z.object({
    kind: z.literal("task"),
    title: z.string().trim().min(1).max(300),
    description: z.string().max(5000),
    due_date: date.nullable(),
    /** When to remind on the due date; absent when no time was asked for. */
    remind_time: clock.nullish(),
    /** How a repeating to-do repeats ("monthly", or "nth:2:wed" for the 2nd Wednesday of every month); absent for a one-off. */
    recurrence: z
      .string()
      .regex(/^(daily|weekdays|weekly|biweekly|monthly|yearly|nth:([1-4]|last):(sun|mon|tue|wed|thu|fri|sat))$/)
      .nullish(),
    ref,
  }),
  /** Follow a website's feed in the Reader: only created after the person presses Create (the server then checks the address). */
  z.object({ kind: z.literal("feed"), title: z.string().trim().min(1).max(200), url: z.string().trim().min(3).max(2048) }),
  /**
   * Things done in the person's connected Zoho account. Like every draft they are only proposed here: nothing is sent to Zoho until the
   * person presses Create on the card, and the server then re-checks every field (see services/integrations/zoho).
   */
  z.object({
    kind: z.literal("zoho_crm"),
    module: z.enum(["Leads", "Contacts", "Accounts"]),
    fields: z.record(z.string().max(40), z.string().max(2000)).refine((f) => Object.keys(f).length <= 10, "Too many fields."),
  }),
  z.object({ kind: z.literal("zoho_mail"), to: z.string().trim().email().max(320), subject: z.string().trim().min(1).max(300), body: z.string().max(10_000) }),
  z.object({ kind: z.literal("zoho_cliq"), channel: z.string().trim().min(1).max(100), text: z.string().trim().min(1).max(4000) }),
  gmailSendSchema,
  gcalEventSchema,
  /**
   * Change or remove something the person already has. The assistant can't see their items, so it only says which one in words (`match`,
   * or the day for a journal entry); the app finds the real items, the person picks the right one and presses the button, and the
   * server then re-checks that item belongs to them. `text` is the new description (to-do) or text (note, journal); `append` adds it to
   * the end instead of replacing.
   */
  z.object({
    kind: z.literal("edit_item"),
    target,
    match: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(300).optional(),
    text: z.string().max(10_000).optional(),
    append: z.boolean().optional(),
    due_date: date.nullable().optional(),
    remind_time: clock.nullish(),
    recurrence: recurrenceRule.nullish(),
    done: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("delete_item"), target, match: z.string().trim().min(1).max(100) }),
]);

export type ChatAction = z.infer<typeof chatActionSchema>;

/**
 * Something the assistant asks the app to SHOW (not create): the person's own journal for a day, a group of their to-dos, notes that
 * match some words, or a day of health figures. The assistant never sees that data; it only names what to show, and the app reads the
 * real items itself and draws them as cards with an Open button. So a show block can't leak or invent content.
 */
export const showItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("journal"), date }),
  z.object({ kind: z.literal("tasks"), scope: z.enum(["today", "overdue", "upcoming", "open"]) }),
  z.object({ kind: z.literal("notes"), query: z.string().trim().max(100).optional() }),
  z.object({ kind: z.literal("health"), date }),
  /** Articles from the person's Reader: the latest, the starred or the unread ones, optionally only from one followed site (matched by name or address) or about a topic (searched in the titles and text). */
  /** Records from the person's connected Zoho account (leads, inbox, invoices, tickets…); `view` picks the list, `query` searches it. Read by the app with the person's own Zoho connection. */
  z.object({ kind: z.literal("zoho"), service: z.enum(ZOHO_SERVICE_IDS), view: z.string().trim().max(20).optional(), query: z.string().trim().max(100).optional() }),
  z.object({ kind: z.literal("rss"), view: z.enum(["latest", "starred", "unread"]).optional(), site: z.string().trim().max(100).optional(), query: z.string().trim().max(100).optional() }),
  composioShowSchema,
]);

export type ShowItem = z.infer<typeof showItemSchema>;

/** Most cards one reply may ask for. */
export const MAX_SHOWS = 3;
const SHOW = /<show-item>\s*([\s\S]*?)\s*<\/show-item>/g;

/** Is this change draft usable? An edit must change something, and a journal entry is found by a date. */
export function changeDraftOk(a: ChatAction): boolean {
  if (a.kind !== "edit_item" && a.kind !== "delete_item") return true;
  if (a.target === "journal" && !/^\d{4}-\d{2}-\d{2}$/.test(a.match)) return false;
  if (a.kind === "delete_item") return true;
  const t = a.target;
  const any = a.title !== undefined || a.text !== undefined || a.due_date !== undefined || a.remind_time !== undefined || a.recurrence !== undefined || a.done !== undefined;
  if (!any) return false;
  // Fields that do not belong to the thing being changed would be silently ignored, so refuse the draft instead.
  if (t === "journal") return a.title === undefined && a.due_date === undefined && a.remind_time === undefined && a.recurrence === undefined && a.done === undefined;
  if (t === "note") return a.due_date === undefined && a.remind_time === undefined && a.recurrence === undefined && a.done === undefined;
  return true;
}

/** What a draft turned into once the user confirmed it. */
export type CreatedItem = { kind: ChatAction["kind"]; path: string; id?: string };

/* ---------- links from a journal entry to the to-dos and notes made from the same message ---------- */

// In a journal draft the assistant marks the words that belong to another draft as `[[words|ref]]`.
const REF_MARK = /\[\[([^\]|\n]{1,200})\|([a-z0-9]{1,12})\]\]/gi;

/** The journal text with the markers removed (what a draft card shows before anything is saved). */
export const stripRefs = (body: string) => body.replace(REF_MARK, "$1");

/** One line for a hover card: what the linked to-do or note is. No quotes or brackets, so it is safe inside a Markdown link title. */
export function describeItem(a: ChatAction): string {
  const clean = (s: string, max: number) =>
    s
      .replace(/[\r\n]+/g, " ")
      .replace(/["[\]()]/g, "")
      .trim()
      .slice(0, max);
  if (a.kind === "task") {
    const due = a.due_date
      ? ` · due ${new Date(`${a.due_date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
      : "";
    return `To-do · ${clean(a.title, 120)}${due}`;
  }
  if (a.kind === "feed") return `Feed · ${clean(a.title, 80)}`;
  if (a.kind === "edit_item" || a.kind === "delete_item") return `${a.kind === "edit_item" ? "Change" : "Delete"} ${a.target === "task" ? "to-do" : a.target === "note" ? "note" : "journal entry"} · ${clean(a.match, 80)}`;
  if (a.kind === "zoho_crm") return `Zoho CRM · ${a.module.slice(0, -1)} · ${clean(a.fields.Last_Name ?? a.fields.Account_Name ?? "", 80)}`;
  if (a.kind === "zoho_mail") return `Zoho Mail · ${clean(a.subject, 80)}`;
  if (a.kind === "zoho_cliq") return `Zoho Cliq · #${clean(a.channel, 40)}`;
  if (a.kind === "gmail_send" || a.kind === "gcal_event") return describeComposioDraft(a);
  if (a.kind === "note") return `Note · ${clean(a.title, 80)}${a.body.trim() ? ` · ${clean(a.body, 100)}` : ""}`;
  return "Journal entry";
}

/**
 * Turns the markers into real links to the items that exist now (`[words](/dashboard/todo?task=… "hover text")`).
 * A marker whose item has not been created yet becomes plain words, and is linked later if the item is created afterwards.
 */
export function resolveRefs(body: string, items: Map<string, { path: string; tip: string }>): string {
  return body.replace(REF_MARK, (_all, text: string, r: string) => {
    const it = items.get(r.toLowerCase());
    return it ? `[${text.replace(/[[\]]/g, "")}](${it.path} "${it.tip}")` : text;
  });
}

/** One draft proposed by the assistant, in order, and whether it has been created yet. */
export type ChatProposal = { index: number; action: ChatAction; created: CreatedItem | null };

const MAX_PROPOSALS = 6;
// A draft is `<create-item>{…}</create-item>`; after the user confirms it, the block becomes `<created-item>{kind,path,action}</created-item>`.
const BLOCK = /<(create-item|created-item)>\s*([\s\S]*?)\s*<\/\1>/g;

const createdSchema = z.object({
  kind: z.enum(["note", "journal", "task", "feed", "zoho_crm", "zoho_mail", "zoho_cliq", "edit_item", "delete_item", ...COMPOSIO_DRAFT_KINDS]),
  path: z.string().max(500),
  id: z.string().max(60).optional(),
  action: chatActionSchema,
});

/**
 * Models often write a multi-line note body (a list, a summary) with real line breaks inside the JSON string, which JSON forbids, so
 * the whole draft would be dropped. This escapes raw line breaks and tabs that sit inside string values and leaves everything else as
 * it was; a valid block is returned unchanged.
 */
export function repairJsonStrings(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of json) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      else if (ch === "\n") {
        out += "\\n";
        continue;
      } else if (ch === "\r") continue;
      else if (ch === "\t") {
        out += "\\t";
        continue;
      }
    } else if (ch === '"') inString = true;
    out += ch;
  }
  return out;
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return JSON.parse(repairJsonStrings(json));
  }
}

const TAGGED = /<(?:create-item|created-item|show-item)>[\s\S]*?<\/(?:create-item|created-item|show-item)>/g;
const FENCED = /```(?:json)?\s*(<(?:create-item|show-item)>[\s\S]*?<\/(?:create-item|show-item)>)\s*```/g;

/** Where the JSON object that starts at `from` ends (string-aware), or -1 when it never closes. */
function objectEnd(s: string, from: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = from; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

/** Wraps JSON objects the model wrote without their tags, in the text outside any tag. */
function wrapPlain(text: string): string {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(/\{\s*"kind"/g)) {
    const start = m.index ?? 0;
    if (start < at) continue;
    const end = objectEnd(text, start);
    if (end < 0) continue;
    const json = text.slice(start, end + 1);
    let tag: "create-item" | "show-item" | null = null;
    try {
      const raw = parseJson(json);
      if (chatActionSchema.safeParse(raw).success) tag = "create-item";
      else if (showItemSchema.safeParse(raw).success) tag = "show-item";
    } catch {
      /* not JSON: leave it as text */
    }
    if (!tag) continue;
    out += `${text.slice(at, start)}<${tag}>${json}</${tag}>`;
    at = end + 1;
  }
  return out + text.slice(at);
}

/**
 * A model sometimes writes a draft's JSON on its own, without the `<create-item>` tags, and the app would show raw JSON in the
 * chat instead of a draft card. A JSON object outside any tag that is a valid draft (or a valid show block) is wrapped in the tag it
 * belongs to, and a code fence around a tagged block is dropped. A reply that already uses the tags is returned as it was.
 */
export function wrapBareJson(text: string): string {
  if (!/\{\s*"kind"/.test(text)) return text;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(TAGGED)) {
    const at = m.index ?? 0;
    out += wrapPlain(text.slice(last, at)) + m[0];
    last = at + m[0].length;
  }
  return (out + wrapPlain(text.slice(last))).replace(FENCED, "$1");
}

function readBlock(tag: string, json: string): { action: ChatAction; created: CreatedItem | null } | null {
  try {
    const raw: unknown = parseJson(json);
    if (tag === "create-item") {
      const r = chatActionSchema.safeParse(raw);
      return r.success && changeDraftOk(r.data) ? { action: r.data, created: null } : null;
    }
    const r = createdSchema.safeParse(raw);
    return r.success ? { action: r.data.action, created: { kind: r.data.kind, path: r.data.path, id: r.data.id } } : null;
  } catch {
    return null; // invalid model output stays inert
  }
}

/**
 * Splits an assistant message into the text to show and the drafts it proposes (up to six, in order).
 * Invalid or surplus blocks are dropped, and the internal protocol is never shown as text. Only drafts the assistant itself
 * wrote are honoured here; a block inside the user's own messages is never parsed (see chat.ts), so pasted text can't create items.
 */
export function parseChatActions(text: string): { body: string; proposals: ChatProposal[]; shows: ShowItem[] } {
  const proposals: ChatProposal[] = [];
  const shows: ShowItem[] = [];
  let body = wrapBareJson(text)
    .replace(SHOW, (_all, json: string) => {
      try {
        const r = showItemSchema.safeParse(parseJson(json));
        if (r.success && shows.length < MAX_SHOWS) shows.push(r.data);
      } catch {
        /* invalid model output stays inert */
      }
      return "";
    })
    .replace(BLOCK, (_all, tag: string, json: string) => {
      const b = readBlock(tag, json);
      if (b && proposals.length < MAX_PROPOSALS) proposals.push({ index: proposals.length, ...b });
      return "";
    });
  // A reply cut off in the middle of a block must not leak raw markup.
  const open = body.search(/<create-item>|<created-item>|<show-item>/);
  if (open >= 0) body = body.slice(0, open);
  return { body: body.replace(/\n{3,}/g, "\n\n").trimEnd(), proposals, shows };
}

/** Back-compat helper: the first draft that has not been created yet. */
export function parseChatAction(text: string): { body: string; action: ChatAction | null } {
  const { body, proposals } = parseChatActions(text);
  return { body, action: proposals.find((p) => !p.created)?.action ?? null };
}

/** Rewrites a message so that the `index`-th draft is marked as created (keeping every other draft as it was). */
export function markCreated(text: string, index: number, created: CreatedItem, action: ChatAction): string {
  let seen = -1;
  return wrapBareJson(text).replace(BLOCK, (all, tag: string, json: string) => {
    if (!readBlock(tag, json)) return all;
    seen++;
    return seen === index ? `<created-item>${JSON.stringify({ ...created, action })}</created-item>` : all;
  });
}

export function itemPath(kind: ChatAction["kind"], id: string, entryDate?: string) {
  if (kind === "note") return `/dashboard/notes?note=${encodeURIComponent(id)}`;
  if (kind === "task") return `/dashboard/todo?task=${encodeURIComponent(id)}`;
  if (kind === "feed") return "/dashboard/workspace/reader";
  return `/dashboard/journal?d=${encodeURIComponent(entryDate ?? "")}`;
}
