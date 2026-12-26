import "server-only";
import { closestMatches, notesMatching, previewOf, tasksInScope, tasksMatching, type ShowNote, type ShowTask } from "@untitled/logic";
import {
  applyDraftEdit,
  describeItem,
  itemPath,
  markCreated,
  MAX_CHANGES,
  needsOwnButton,
  parseChatActions,
  resolveRefs,
  type ChatAction,
  type ChatProposal,
  type CreatedItem,
} from "../../../lib/chat-actions";
import { isoDate } from "../../../lib/dates";
import { draftDue } from "../../../lib/tasks";
import { userDb } from "../../db/builders";
import { getMessageBody, replaceMessageBody } from "../../repositories/chat-messages.repository";
import { createJournalEntry, setJournalBody } from "../../repositories/journal.repository";
import { createNote } from "../../repositories/notes.repository";
import { createTask, createTasks } from "../../repositories/tasks.repository";
import { setTaskDone } from "../tasks/tasks.service";
import { deleteObjects, ownsKey, validKey } from "../../storage";
import { ValidationError } from "../../errors";
import { addFeed } from "../rss/rss.service";
import { createCrmRecord, postZohoCliq, sendZohoMail } from "../integrations/zoho";
import { create as createYouDo } from "../automation/automation.service";
import { create as createWidget } from "../widgets/widgets.service";
import { createCalendarEvent, sendGmail } from "../composio";

type Db = ReturnType<typeof userDb>;
type ChangeAction = Extract<ChatAction, { kind: "edit_item" | "delete_item" }>;
const isChange = (a: ChatAction): a is ChangeAction => a.kind === "edit_item" || a.kind === "delete_item";
type TaskDraft = Extract<ChatAction, { kind: "task" }>;
type ListDraft = Extract<ChatAction, { kind: "tasks" }>;
const asTask = (it: ListDraft["items"][number]): TaskDraft => ({ kind: "task", title: it.title, description: it.description ?? "", due_date: it.due_date ?? null, remind_time: it.remind_time, recurrence: it.recurrence });

/** The row a to-do draft becomes. A repeating to-do needs a first date that fits its rule ("every 2nd Wednesday" starts on the next one). */
function taskRow(a: TaskDraft, today: string) {
  const recurrence = a.recurrence ?? null;
  const due_date = draftDue(a.due_date, recurrence, today);
  // A reminder is only kept with a day to remind on.
  return { title: a.title, description: a.description, due_date, recurrence, remind_time: due_date ? (a.remind_time ?? null) : null };
}
type Links = Map<string, { path: string; tip: string }>;

/** The to-dos and notes of this message that exist now, by the short `ref` the journal draft uses to point at them. */
function linksOf(proposals: ChatProposal[]): Links {
  const m: Links = new Map();
  for (const p of proposals) {
    const a = p.action;
    if (p.created?.ids && a.kind === "tasks")
      a.items.forEach((it, i) => {
        const id = p.created?.ids?.[i];
        if (it.ref && id) m.set(it.ref, { path: itemPath("task", id), tip: describeItem(asTask(it)) });
      });
    if (p.created && (a.kind === "task" || a.kind === "note") && a.ref) m.set(a.ref, { path: p.created.path, tip: describeItem(a) });
  }
  return m;
}

/** One real item a change draft might mean, shown to the person so they pick the right one. */
export type Target = { id: string; title: string; hint: string };
const MAX_TARGETS = 6;
/** How many of the person's items are searched. */
const POOL = 2000;
const LISTS = { task: "/dashboard/todo", note: "/dashboard/notes", journal: "/dashboard/journal" } as const;

type TaskRow = ShowTask & { description: string | null; created_at: string };

/**
 * The person's own items that a change draft could mean. The assistant only named them in words (or as a group, such as every overdue
 * to-do); this reads the real ones as the signed-in person (Row-Level Security applies), so nothing about them ever went to the AI
 * provider. When no item holds all the words, the closest ones are offered, but never for a change to many: there a near miss could
 * be ticked without being noticed.
 */
export async function findTargets(db: Db, a: ChangeAction, today = isoDate()): Promise<Target[]> {
  const limit = a.all ? MAX_CHANGES : MAX_TARGETS;
  if (a.target === "journal") {
    const { data } = await db.from("journal_entries").select("id,entry_date,body").eq("entry_date", a.match).order("created_at");
    return ((data as { id: string; entry_date: string; body: string }[] | null) ?? []).slice(0, limit).map((e) => ({ id: e.id, title: `Journal · ${e.entry_date}`, hint: previewOf(e.body, 90) }));
  }
  if (a.target === "note") {
    const { data } = await db.from("notes").select("id,title,body,updated_at").is("deleted_at", null).order("updated_at", { ascending: false }).limit(POOL);
    const all = (data as ShowNote[] | null) ?? [];
    const exact = notesMatching(all, a.match, limit).items;
    const found = exact.length || a.all ? exact : closestMatches(all, a.match, (n) => `${n.title}\n${n.body}`, limit);
    return found.map((n) => ({ id: n.id, title: n.title || "Untitled", hint: previewOf(n.body, 90) }));
  }
  const { data } = await db.from("tasks").select("id,title,description,due_date,done,cancelled,archived,created_at").order("done").order("created_at", { ascending: false }).limit(POOL);
  const rows = (data as TaskRow[] | null) ?? [];
  const all = !a.scope ? rows : a.scope === "done" ? rows.filter((t) => t.done && !t.archived) : tasksInScope(rows, a.scope, today, rows.length).items;
  const exact = a.match ? tasksMatching(all, a.match, limit).items : all.slice(0, limit);
  const found = exact.length || a.all ? exact : closestMatches(all, a.match, (t) => `${t.title}\n${t.description ?? ""}`, limit);
  return found.map((t) => ({ id: t.id, title: t.title, hint: t.done ? "Done" : t.due_date ? `Due ${t.due_date}` : "No due date" }));
}

/** The targets for the `which`-th draft of one of the caller's own assistant messages (null when it is not a change draft). */
export async function listChatTargets(userId: string, messageId: string, which: number, today?: string): Promise<Target[] | null> {
  const db = userDb(userId);
  const text = await getMessageBody(db, messageId);
  if (text === null) return null;
  const p = parseChatActions(text).proposals.find((x) => x.index === which && !x.created);
  return p && isChange(p.action) ? findTargets(db, p.action, today) : null;
}

/** Applies a change draft to the items the person ticked (re-checked against the targets, so only items the card offered can be changed). */
async function change(userId: string, db: Db, a: ChangeAction, picked: string[], today: string): Promise<CreatedItem> {
  const targets = (await findTargets(db, a, today)).filter((t) => picked.includes(t.id)).slice(0, a.all ? MAX_CHANGES : 1);
  if (!targets.length) throw new ValidationError("That item isn’t there any more. Pick it again.");
  const ids = targets.map((t) => t.id);
  const table = a.target === "task" ? "tasks" : a.target === "note" ? "notes" : "journal_entries";
  const many = ids.length > 1 ? { count: ids.length } : {};

  if (a.kind === "delete_item") {
    const files =
      a.target === "journal"
        ? (((await db.from(table).select("attachments").in("id", ids)).data ?? []) as { attachments: { path: string }[] | null }[]).flatMap((e) => (e.attachments ?? []).map((f) => f.path))
        : [];
    // Notes go to the Trash (restorable for 30 days); to-dos and journal entries are removed, as the Delete button on the page does.
    const q = a.target === "note" ? db.from(table).update({ deleted_at: new Date().toISOString() }) : db.from(table).delete();
    const { error } = await q.in("id", ids);
    if (error) throw new Error("Could not delete");
    // The entry is gone either way; a file left behind is private and not something to stop for.
    const own = files.filter((f) => validKey(f) && ownsKey(userId, f));
    if (own.length) await deleteObjects("note-files", own).catch(() => undefined);
    return { kind: a.kind, id: ids[0], path: LISTS[a.target], ...many };
  }
  for (const id of ids) await edit(userId, db, a, table, id, today);
  const one = a.target === "journal" ? itemPath("journal", ids[0]!, a.match) : itemPath(a.target, ids[0]!);
  return { kind: a.kind, id: ids[0], path: ids.length > 1 ? LISTS[a.target] : one, ...many };
}

async function edit(userId: string, db: Db, a: Extract<ChangeAction, { kind: "edit_item" }>, table: string, id: string, today: string) {
  const current = a.append ? await db.from(table).select(a.target === "task" ? "description" : "body").eq("id", id).single() : null;
  const old = current?.data ? String((current.data as Record<string, unknown>).description ?? (current.data as Record<string, unknown>).body ?? "") : "";
  const text = a.text === undefined ? undefined : a.append && old ? `${old}\n\n${a.text}` : a.text;
  const set: Record<string, unknown> = {};
  if (a.target === "task") {
    if (a.title !== undefined) set.title = a.title;
    if (text !== undefined) set.description = text;
    if (a.due_date !== undefined) set.due_date = a.due_date;
    if (a.recurrence !== undefined) set.recurrence = a.recurrence;
    if (a.remind_time !== undefined) set.remind_time = a.remind_time;
    // A repeating to-do needs a date (a database rule), and so does a reminder: one asked for without any date starts today.
    if ((a.recurrence || a.remind_time) && a.due_date === undefined) {
      const row = (await db.from("tasks").select("due_date").eq("id", id).single()).data as { due_date: string | null } | null;
      if (!row?.due_date) set.due_date = draftDue(null, a.recurrence ?? null, today) ?? today;
    }
    if (a.due_date === null) {
      set.recurrence = null;
      set.remind_time = null;
    }
  } else {
    if (a.target === "note" && a.title !== undefined) set.title = a.title;
    if (text !== undefined) set.body = text;
    set.updated_at = new Date().toISOString();
  }
  if (Object.keys(set).length) {
    const { error } = await db.from(table).update(set).eq("id", id);
    if (error) throw new Error("Could not update");
  }
  // Ticking goes through the to-do service, so finishing a repeating to-do from chat creates the next one too.
  if (a.target === "task" && a.done !== undefined) await setTaskDone(userId, id, { done: a.done, today });
}

async function create(userId: string, db: Db, action: ChatAction, links: Links, picked: string[], today: string, timeZone?: string): Promise<CreatedItem> {
  if (isChange(action)) return change(userId, db, action, picked, today);
  if (action.kind === "email_draft") throw new ValidationError("Copy this email or open it in your mail app to send it.");
  if (action.kind === "note") {
    const n = await createNote(db, { title: action.title, body: action.body });
    return { kind: "note", id: n.id, path: itemPath("note", n.id) };
  }
  if (action.kind === "journal") {
    // The journal text links to the to-dos and notes made from the same message (those that exist so far).
    const j = await createJournalEntry(db, { body: resolveRefs(action.body, links), entry_date: action.entry_date });
    return { kind: "journal", id: j.id, path: itemPath("journal", j.id, j.entry_date) };
  }
  if (action.kind === "tasks") {
    const ids = await createTasks(db, action.items.map((it) => taskRow(asTask(it), today)));
    // The ids are only needed (and only stored in the message) when a journal entry links to some of them.
    return { kind: "tasks", path: itemPath("tasks", ""), ...(action.items.some((it) => it.ref) ? { ids } : {}) };
  }
  if (action.kind === "feed") {
    const f = await addFeed(userId, action.url);
    return { kind: "feed", id: f.id, path: itemPath("feed", f.id) };
  }
  if (action.kind === "youdo") {
    const { kind, ...input } = action;
    const y = await createYouDo(userId, input, timeZone);
    return { kind, id: y.id, path: itemPath("youdo", y.id) };
  }
  if (action.kind === "widget") {
    const { kind, ...input } = action;
    const w = await createWidget(userId, input);
    return { kind, id: w.id, path: itemPath("widget", w.id) };
  }
  // Zoho: sent only now, because the person pressed Create. The service re-checks every field before calling Zoho.
  if (action.kind === "zoho_crm") {
    const r = await createCrmRecord(userId, action.module, action.fields);
    return { kind: action.kind, id: r.id || undefined, path: r.url };
  }
  if (action.kind === "zoho_mail") return { kind: action.kind, path: (await sendZohoMail(userId, action)).url };
  if (action.kind === "zoho_cliq") return { kind: action.kind, path: (await postZohoCliq(userId, action)).url };
  // Gmail, Google Calendar and Google Drive (Google sign-in): also only now, after the button press, and checked again by the service.
  if (action.kind === "gmail_send") return { kind: action.kind, path: (await sendGmail(userId, action)).url };
  if (action.kind === "gcal_event") {
    const r = await createCalendarEvent(userId, action);
    return { kind: action.kind, id: r.id || undefined, path: r.url };
  }
  const t = await createTask(db, taskRow(action, today));
  return { kind: "task", id: t.id, path: itemPath("task", t.id) };
}

/**
 * Creates drafts the assistant proposed in one of its messages, but only because the user pressed Create in the chat.
 * `which` is one draft (its position in the message) or "all" for every draft not yet created. Each created draft is marked
 * in the message, so pressing a button twice can never create the same item twice. Returns the items created now.
 *
 * `items` holds, per list draft, which of its to-dos the person kept ticked (all of them when it isn't mentioned); a list with none
 * left is skipped. `edits` holds, per draft, what the person changed on its card. `today` is the day on the person's own clock.
 *
 * To-dos and notes are created before the journal entry, so the entry can link to them. If the journal entry was saved earlier
 * and a to-do or note is created later, the entry is updated to link to it too.
 */
export async function createChatItems(
  userId: string,
  messageId: string,
  which: number | "all",
  opts: { targetId?: string; targetIds?: string[]; edits?: Record<string, Record<string, string>>; items?: Record<string, number[]>; today?: string; timeZone?: string } = {},
) {
  const today = opts.today ?? isoDate();
  /** The draft with only the to-dos the person kept. */
  const kept = (p: ChatProposal): ChatAction => {
    const picked = opts.items?.[p.index];
    const edited = applyDraftEdit(p.action, opts.edits?.[p.index]);
    if (!edited) throw new ValidationError("Something in that draft isn’t right. Check the address, title and dates.");
    if (edited !== p.action) return edited;
    return p.action.kind === "tasks" && picked ? { ...p.action, items: p.action.items.filter((_, i) => picked.includes(i)) } : p.action;
  };
  const empty = (a: ChatAction) => a.kind === "tasks" && a.items.length === 0;
  const db = userDb(userId);
  let text = await getMessageBody(db, messageId); // null unless it is the caller's own assistant message
  if (text === null) return null;
  let proposals = parseChatActions(text).proposals;
  const todo = proposals
    // "Create all" never changes, deletes or sends anything: those drafts have their own button.
    .filter((p) => !p.created && (which === "all" ? !needsOwnButton(p.action.kind) : p.index === which) && !empty(kept(p)))
    .sort((a, b) => Number(a.action.kind === "journal") - Number(b.action.kind === "journal") || a.index - b.index);
  if (!todo.length) return null;

  const made: CreatedItem[] = [];
  for (const p of todo) {
    const action = kept(p);
    const item = await create(userId, db, action, linksOf(proposals), opts.targetIds ?? (opts.targetId ? [opts.targetId] : []), today, opts.timeZone);
    text = markCreated(text, p.index, item, action);
    made.push(item);
    // Save after every item so a failure part-way keeps what was already created marked as created.
    await replaceMessageBody(db, messageId, text);
    proposals = parseChatActions(text).proposals;
  }

  // A journal entry saved before these items existed gets its links now.
  if (made.some((m) => m.kind !== "journal")) {
    const links = linksOf(proposals);
    for (const p of proposals) {
      if (p.action.kind === "journal" && p.created?.id && !todo.some((t) => t.index === p.index))
        await setJournalBody(db, p.created.id, resolveRefs(p.action.body, links));
    }
  }
  return made;
}
