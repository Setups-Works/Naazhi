import { splitSources, type WebSource } from "./webSources";
import { z } from "zod";
import { composioShowSchema, COMPOSIO_DRAFT_KINDS, describeComposioDraft, gcalEventSchema, gmailSendSchema } from "./composioActions";

import { youDoDraftSchema } from "./youdo";
import { widgetDraftSchema } from "./customWidgets";
import { youDoWhen } from "@untitled/logic/youdo";
import { widgetSays } from "@untitled/logic/customWidgets";

// The Gmail and Google Calendar blocks (Google sign-in) live in their own file; they are part of the schemas below.
export * from "./composioActions";

/** The Zoho services a card can show. The same list is in apps/web/src/lib/zoho (a unit test keeps the two equal). */
export const ZOHO_SERVICE_IDS = ["mail", "calendar", "cliq", "workdrive", "projects", "sign", "crm", "books", "billing", "expense", "desk", "people", "recruit"] as const;

/** A time of day on the person's own clock, "HH:MM". */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const recurrenceRule = z.string().regex(/^(daily|weekdays|weekly|biweekly|monthly|yearly|nth:([1-4]|last):(sun|mon|tue|wed|thu|fri|sat))$/);
/** A date that exists in the calendar ("2026-02-30" does not, and one such row would make the database refuse a whole list). */
const isRealDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
/** Most to-dos one list draft may hold. */
export const MAX_LIST_ITEMS = 100;
/** What a change draft can point at. A to-do or note is found by words (`match`); a journal entry by its day (`match` is a date). */
export const CHANGE_TARGETS = ["task", "note", "journal"] as const;
const target = z.enum(CHANGE_TARGETS);
/** A whole group of to-dos a change can be about, instead of (or together with) words from the title. */
export const TASK_GROUPS = ["today", "overdue", "upcoming", "open", "done"] as const;
/** Most items one change or delete draft may touch. */
export const MAX_CHANGES = 100;
const which = {
  match: z.string().trim().max(100).default(""),
  /** Every item that matches, not just one: the card lists them ticked and the person unticks what should stay. */
  all: z.boolean().optional(),
  scope: z.enum(TASK_GROUPS).optional(),
};
/** A short label a journal draft uses to point at a to-do or note draft from the same reply (see `[[text|ref]]` below). */
const ref = z
  .string()
  .regex(/^[a-z0-9]{1,12}$/i)
  .transform((r) => r.toLowerCase()) // models write "A1" as often as "a1"; markers and refs are compared in lower case
  .optional();

/**
 * One to-do of a list draft. A detail the model got wrong (a date that doesn't exist, an unknown repeat) is left out rather than losing
 * the to-do, and the card shows it without a date so the person notices.
 */
const listItem = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(5000).optional().catch(undefined),
  due_date: date.refine(isRealDay).nullish().catch(null),
  remind_time: clock.nullish().catch(null),
  recurrence: recurrenceRule.nullish().catch(null),
  ref: ref.catch(undefined),
});
export type ListDraftItem = z.infer<typeof listItem>;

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
  /** Many to-dos at once (birthdays, bills, deadlines): one card, where the person unticks what they don't want, and one button. */
  z.object({ kind: z.literal("tasks"), title: z.string().trim().min(1).max(200), items: z.array(listItem).min(1).max(MAX_LIST_ITEMS) }),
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
    ...which,
    title: z.string().trim().min(1).max(300).optional(),
    text: z.string().max(10_000).optional(),
    append: z.boolean().optional(),
    due_date: date.nullable().optional(),
    remind_time: clock.nullish(),
    recurrence: recurrenceRule.nullish(),
    done: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("delete_item"), target, ...which }),
  /** An email for someone without a connected mailbox: they copy it or open it in their own mail app. Nothing is sent by Naazhi. */
  z.object({ kind: z.literal("email_draft"), to: z.union([z.literal(""), z.string().trim().email().max(320)]).default(""), subject: z.string().trim().min(1).max(300), body: z.string().max(10_000) }),
  /** Something Naazhi will do on its own from now on (an automation). Set up only after the person presses the button. */
  youDoDraftSchema,
  /** A widget for the home screen and Workspace. It only says what to show; the items are read when it is drawn. */
  widgetDraftSchema,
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
  /** The person's YouDos (automations): which are on, when each comes next, and how much of the month is used. */
  z.object({ kind: z.literal("youdo") }),
  /** The person's own widgets, with what they show right now. */
  z.object({ kind: z.literal("widgets") }),
]);

export type ShowItem = z.infer<typeof showItemSchema>;

/* ---------- what comes with a reply but isn't part of it: suggested next messages and a name for a new chat ---------- */

export const MAX_FOLLOW_UPS = 3;
const TAIL_TAGS = ["<follow-ups>", "<chat-title>"] as const;

/** Cuts one `<tag>…</tag>` out of a reply. One that has only partly arrived is cut off too. */
function takeTag(reply: string, tag: string): { text: string; inner: string | null } {
  const at = reply.indexOf(tag);
  if (at < 0) return { text: reply, inner: null };
  const close = tag.replace("<", "</");
  const end = reply.indexOf(close, at);
  if (end < 0) return { text: reply.slice(0, at).trimEnd(), inner: null };
  return { text: `${reply.slice(0, at).trimEnd()}${reply.slice(end + close.length)}`.trimEnd(), inner: reply.slice(at + tag.length, end) };
}

/** The texts of a JSON list, also when the model forgot its closing bracket or a comma. */
function quoted(list: string): string[] {
  return (list.match(/"(?:[^"\\]|\\.)*"/g) ?? []).flatMap((x) => {
    try {
      return [JSON.parse(x) as string];
    } catch {
      return [];
    }
  });
}

/**
 * Takes the suggested next messages (`<follow-ups>["…","…"]</follow-ups>`) and the name for a new chat (`<chat-title>…</chat-title>`) out
 * of a reply. They are never saved with it. Works on a reply that is still streaming: a block (or a tag) that has only partly arrived is
 * hidden too.
 */
export function takeFollowUps(reply: string): { text: string; followUps: string[]; title: string | null } {
  const named = takeTag(reply, "<chat-title>");
  const next = takeTag(named.text, "<follow-ups>");
  let text = next.text;
  const open = text.lastIndexOf("<");
  const rest = open >= 0 ? text.slice(open) : "";
  if (rest.length > 1 && TAIL_TAGS.some((t) => rest.length < t.length && t.startsWith(rest))) text = text.slice(0, open).trimEnd();
  const title = named.inner?.replace(/\s+/g, " ").replace(/^["“'#\s]+|["”'.\s]+$/g, "").slice(0, 80) || null;
  const said = quoted(next.inner ?? "").map((x) => x.replace(/\s+/g, " ").trim());
  const followUps = [...new Set(said)].filter((x) => x.length > 1 && x.length <= 100).slice(0, MAX_FOLLOW_UPS);
  return { text, followUps, title };
}

/** Is the model writing a card right now? Its block is hidden while it arrives, so the chat says so instead of standing still. */
export const isPreparing = (reply: string): "draft" | "show" | null => {
  const draft = reply.lastIndexOf("<create-item>");
  const show = reply.lastIndexOf("<show-item>");
  if (draft >= 0 && !reply.includes("</create-item>", draft)) return "draft";
  if (show >= 0 && !reply.includes("</show-item>", show)) return "show";
  return draft >= 0 ? "draft" : null;
};

/**
 * What today's apps can draw, sent with every request. 2: changes to many items at once, and emails without a connected mailbox.
 * 3: web search (its steps and sources), and YouDo and widget drafts and lists.
 */
export const CHAT_CARDS = 3;

/** An answer whose drafts were already saved can't be written again: the saved items would be left without their card. */
export const canRedo = (reply: string) => !reply.includes("<created-item>");

/** Most cards one reply may ask for. */
export const MAX_SHOWS = 3;
const SHOW = /<show-item>\s*([\s\S]*?)\s*<\/show-item>/g;

/** Is this change draft usable? An edit must change something, and a journal entry is found by a date. */
export function changeDraftOk(a: ChatAction): boolean {
  if (a.kind !== "edit_item" && a.kind !== "delete_item") return true;
  // Something has to say which one: words, or for to-dos a group.
  if (!a.match && !(a.target === "task" && a.scope)) return false;
  if (a.scope && a.target !== "task") return false;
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
export type CreatedItem = {
  kind: ChatAction["kind"];
  path: string;
  id?: string;
  /** For a list draft whose to-dos a journal entry points at: their ids, in the order of the draft's items. */
  ids?: string[];
  /** How many items a change or delete touched, when it was more than one. */
  count?: number;
};

/**
 * Drafts that need their own button press, so "Create all" leaves them alone: a change or deletion (the person picks the item first), and
 * anything that leaves the app (an email, a chat message, a calendar event or a record in a connected service).
 */
export const needsOwnButton = (kind: ChatAction["kind"]) =>
  kind === "edit_item" || kind === "delete_item" || kind === "email_draft" || kind === "youdo" || kind === "widget" || kind.startsWith("zoho_") || (COMPOSIO_DRAFT_KINDS as readonly string[]).includes(kind);

/** What a set of drafts holds, for the line above "Create all": "1 journal entry · 2 notes · 12 to-dos". `picked` holds the chosen items of list drafts. */
export function draftSummary(proposals: { index: number; action: ChatAction }[], picked: Record<number, number[]> = {}): string {
  let journal = 0;
  let notes = 0;
  let tasks = 0;
  let feeds = 0;
  for (const { index, action: a } of proposals) {
    if (a.kind === "journal") journal++;
    else if (a.kind === "note") notes++;
    else if (a.kind === "task") tasks++;
    else if (a.kind === "tasks") tasks += picked[index]?.length ?? a.items.length;
    else if (a.kind === "feed") feeds++;
  }
  const part = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
  return [part(journal, "journal entry", "journal entries"), part(notes, "note", "notes"), part(tasks, "to-do", "to-dos"), part(feeds, "feed", "feeds")].filter(Boolean).join(" · ");
}

/* ---------- links from a journal entry to the to-dos and notes made from the same message ---------- */

// In a journal draft the assistant marks the words that belong to another draft as `[[words|ref]]`.
// A model sometimes closes it with one bracket; that must not show up as stray marks in someone's journal.
const REF_MARK = /\[\[([^\]|\n]{1,200})\|([a-z0-9]{1,12})\]\]?/gi;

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
  if (a.kind === "tasks") return `To-dos · ${clean(a.title, 80)}`;
  if (a.kind === "feed") return `Feed · ${clean(a.title, 80)}`;
  if (a.kind === "edit_item" || a.kind === "delete_item") return `${a.kind === "edit_item" ? "Change" : "Delete"} ${a.target === "task" ? "to-do" : a.target === "note" ? "note" : "journal entry"} · ${clean(a.match || (a.scope ?? ""), 80)}`;
  if (a.kind === "youdo") return `YouDo · ${clean(a.title, 80)} · ${clean(youDoWhen(a), 80)}`;
  if (a.kind === "widget") return `Widget · ${clean(a.title, 40)} · ${clean(widgetSays(a), 120)}`;
  if (a.kind === "email_draft") return `Email · ${clean(a.subject, 80)}`;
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

/** Enough for a whole day told in one message: the entry, a few notes and the to-dos (long lists are one draft). */
export const MAX_PROPOSALS = 12;
// A draft is `<create-item>{…}</create-item>`; after the user confirms it, the block becomes `<created-item>{kind,path,action}</created-item>`.
const BLOCK = /<(create-item|created-item)>\s*([\s\S]*?)\s*<\/\1>/g;

const createdSchema = z.object({
  kind: z.enum(["note", "journal", "task", "tasks", "feed", "zoho_crm", "zoho_mail", "zoho_cliq", "edit_item", "delete_item", "email_draft", "youdo", "widget", ...COMPOSIO_DRAFT_KINDS]),
  path: z.string().max(500),
  id: z.string().max(60).optional(),
  ids: z.array(z.string().max(60)).max(MAX_LIST_ITEMS).optional(),
  count: z.number().int().min(1).max(MAX_CHANGES).optional(),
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
    return r.success ? { action: r.data.action, created: { kind: r.data.kind, path: r.data.path, id: r.data.id, ...(r.data.ids ? { ids: r.data.ids } : {}), ...(r.data.count ? { count: r.data.count } : {}) } } : null;
  } catch {
    return null; // invalid model output stays inert
  }
}

/**
 * Splits an assistant message into the text to show and the drafts it proposes (up to `MAX_PROPOSALS`, in order).
 * Invalid or surplus blocks are dropped, and the internal protocol is never shown as text. Only drafts the assistant itself
 * wrote are honoured here; a block inside the user's own messages is never parsed (see chat.ts), so pasted text can't create items.
 */
export function parseChatActions(text: string): { body: string; proposals: ChatProposal[]; shows: ShowItem[]; sources: WebSource[] } {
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
  // A divider the model drew above its drafts would be left dangling once they are cards.
  const { body: words, sources } = splitSources(body.replace(/\n{3,}/g, "\n\n").trimEnd());
  return { body: words.replace(/\n-{3,}$/, "").trimEnd(), proposals, shows, sources };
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
  // Inbox shows all of them, with and without a date; the usual first view (Today) would look empty.
  if (kind === "tasks") return "/dashboard/todo?v=inbox";
  if (kind === "youdo") return "/dashboard/settings/youdo";
  if (kind === "widget") return "/dashboard/workspace";
  if (kind === "feed") return "/dashboard/workspace/reader";
  return `/dashboard/journal?d=${encodeURIComponent(entryDate ?? "")}`;
}
