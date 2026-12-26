import { chatActionSchema, stripRefs, type ChatAction } from "./chatActions";

/**
 * What a person can change on a draft card before saving or sending it. The card's form and the server both read this list, so a field
 * that isn't here can't be changed, and the result is checked with the same schema as the assistant's own draft.
 */
export type DraftField = { name: string; label: string; type: "text" | "area" | "email" | "date" | "time"; value: string; required?: boolean };

const f = (name: string, label: string, type: DraftField["type"], value: string | null | undefined, required = false): DraftField => ({ name, label, type, value: value ?? "", ...(required ? { required } : {}) });

export function draftFields(a: ChatAction): DraftField[] {
  switch (a.kind) {
    case "note":
      return [f("title", "Title", "text", a.title, true), f("body", "Text", "area", a.body)];
    case "journal":
      return [f("entry_date", "Day", "date", a.entry_date, true), f("body", "Entry", "area", stripRefs(a.body), true)];
    case "task":
      return [f("title", "To-do", "text", a.title, true), f("due_date", "Due", "date", a.due_date), f("remind_time", "Time", "time", a.remind_time), f("description", "Details", "area", a.description)];
    case "gmail_send":
    case "zoho_mail":
    case "email_draft":
      return [f("to", "To", "email", a.to, a.kind !== "email_draft"), f("subject", "Subject", "text", a.subject, true), f("body", "Message", "area", a.body, true)];
    case "zoho_cliq":
      return [f("text", "Message", "area", a.text, true)];
    case "youdo":
      return [f("title", "Name", "text", a.title, true), ...(a.trigger === "schedule" ? [f("time", "Time", "time", a.time, true)] : [f("mail_match", "Email to look for", "text", a.mail_match)]), f("instruction", "What to do", "area", a.instruction, true)];
    case "widget":
      return []; // its own form changes all of it (see WIDGET_EDIT)
    case "gcal_event":
      return [
        f("title", "Event", "text", a.title, true),
        f("date", "Day", "date", a.date, true),
        f("start_time", "Starts", "time", a.start_time),
        f("end_time", "Ends", "time", a.end_time),
        f("location", "Place", "text", a.location),
        f("description", "Details", "area", a.description),
      ];
    default:
      return [];
  }
}

/** A widget draft is changed as a whole, in the widget form: the edit holds the new one as JSON under this name. */
export const WIDGET_EDIT = "widget";

function readWidget(json: string): object | null {
  try {
    const v: unknown = JSON.parse(json);
    return typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

/** The draft with the person's changes, or null when they make it unusable (an address that isn't one, no title). */
export function applyDraftEdit(a: ChatAction, edit: Record<string, string> | undefined): ChatAction | null {
  if (!edit) return a;
  const next: Record<string, unknown> = { ...a, ...(a.kind === "widget" && edit[WIDGET_EDIT] ? { ...readWidget(edit[WIDGET_EDIT]), kind: a.kind } : {}) };
  for (const field of draftFields(a)) {
    const v = edit[field.name];
    // Untouched text keeps what isn't shown in the form, such as a journal entry's links to its to-dos.
    if (v === undefined || v === field.value) continue;
    next[field.name] = (field.type === "date" || field.type === "time") && !v ? null : field.type === "area" ? v : v.trim();
  }
  if (a.kind === "gcal_event" && !next.start_time) next.end_time = null;
  const r = chatActionSchema.safeParse(next);
  return r.success ? r.data : null;
}

/** True when an email draft still needs an address before it can be sent. */
export const needsAddress = (a: ChatAction) => (a.kind === "gmail_send" || a.kind === "zoho_mail") && !a.to;

/** Opens the person's own mail app with the draft filled in. */
export const mailtoLink = (m: { to: string; subject: string; body: string }) =>
  `mailto:${encodeURIComponent(m.to).replace(/%40/g, "@")}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body.replace(/\r?\n/g, "\r\n"))}`;

/** One-tap requests under an email that hasn't been sent; each is an ordinary chat message. */
export const EMAIL_TWEAKS = [
  { label: "Shorter", ask: "Make the email shorter." },
  { label: "Friendlier", ask: "Make the email friendlier." },
  { label: "More formal", ask: "Make the email more formal." },
] as const;
export const isEmailDraft = (kind: string) => kind === "gmail_send" || kind === "zoho_mail" || kind === "email_draft";
