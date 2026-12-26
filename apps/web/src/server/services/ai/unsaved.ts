import { parseChatActions, type ChatAction } from "@untitled/validation";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * “Make it Sunday”, said about a to-do or note that is still a draft: there is nothing saved to change yet, so a change that names exactly
 * that draft becomes the draft itself, written again with the change in it. Null when the change is about something else.
 */
export function redraft(change: Record<string, unknown>, previous: string): ChatAction | null {
  if (change.kind !== "edit_item" || change.all || typeof change.match !== "string" || change.done !== undefined) return null;
  const match = change.match;
  const draft = parseChatActions(previous).proposals.find((p) => !p.created && p.action.kind === change.target && "title" in p.action && typeof p.action.title === "string" && same(p.action.title, match))?.action;
  const title = typeof change.title === "string" && change.title.trim() ? change.title : undefined;
  const text = typeof change.text === "string" ? change.text : undefined;
  const add = (old: string) => (text === undefined ? old : change.append && old ? `${old}\n${text}` : text);
  if (draft?.kind === "note") return { ...draft, title: title ?? draft.title, body: add(draft.body) };
  if (draft?.kind !== "task") return null;
  const next: Record<string, unknown> = { ...draft, title: title ?? draft.title, description: add(draft.description) };
  for (const f of ["due_date", "remind_time", "recurrence"]) if (change[f] !== undefined) next[f] = change[f];
  return next as ChatAction; // the reply is parsed with the draft schema before anything is shown or saved
}
