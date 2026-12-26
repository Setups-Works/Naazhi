"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Icon as FA } from "@/components/ui/Icon";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { faAddressCard, faBolt, faBookOpen, faCalendarDays, faComments, faEnvelope, faListCheck, faPenToSquare, faRss, faTableColumns, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { applyDraftEdit, draftFields, draftSummary, EMAIL_TWEAKS, eventTimeLabel, isComposioDraft, isEmailDraft, mailtoLink, needsAddress, needsOwnButton, stripRefs, type ChatAction, type ChatProposal, type ListDraftItem } from "../../../lib/chat-actions";
import DraftForm from "./DraftForm";
import { dayText } from "./dayText";
import TargetPicker from "./TargetPicker";
import { qk } from "../../../lib/query/keys";
import { isoDate } from "../../../lib/dates";
import { draftDue, recurrenceLabel } from "../../../lib/tasks";
import { reportApi } from "@untitled/api-client";
import { clockLabel } from "@untitled/logic";
import { readsLabel, youDoWhen } from "@untitled/logic/youdo";
import WidgetDraft from "../../../features/widgets/WidgetDraft";
import { WIDGET_EDIT } from "@untitled/validation";

const ICON: Record<ChatAction["kind"], IconDefinition> = {
  journal: faBookOpen,
  task: faListCheck,
  tasks: faListCheck,
  note: faPenToSquare,
  feed: faRss,
  email_draft: faEnvelope,
  youdo: faBolt,
  widget: faTableColumns,
  zoho_crm: faAddressCard,
  zoho_mail: faEnvelope,
  zoho_cliq: faComments,
  gmail_send: faEnvelope,
  gcal_event: faCalendarDays,
  edit_item: faPenToSquare,
  delete_item: faTrashCan,
};
const LABEL: Record<ChatAction["kind"], string> = {
  task: "to-do",
  tasks: "to-dos",
  journal: "journal entry",
  note: "note",
  feed: "feed",
  email_draft: "email",
  youdo: "YouDo",
  widget: "widget",
  zoho_crm: "record",
  zoho_mail: "email",
  zoho_cliq: "message",
  gmail_send: "email",
  gcal_event: "event",
  edit_item: "change",
  delete_item: "deletion",
};
const WHERE: Record<ChatAction["kind"], string> = {
  task: "To-do",
  tasks: "To-do",
  journal: "Journal",
  note: "Notes",
  feed: "Reader",
  email_draft: "Email",
  youdo: "YouDo",
  widget: "Widgets",
  zoho_crm: "Zoho CRM",
  zoho_mail: "Zoho Mail",
  zoho_cliq: "Zoho Cliq",
  gmail_send: "Gmail",
  gcal_event: "Google Calendar",
  edit_item: "Change",
  delete_item: "Delete",
};
/** What the button says for each draft: Zoho actions say exactly what will happen, because they reach outside the app. */
const CREATE: Record<ChatAction["kind"], string> = {
  task: "Create to-do",
  tasks: "Create to-dos",
  journal: "Create journal entry",
  note: "Create note",
  feed: "Create feed",
  email_draft: "Open in mail app",
  youdo: "Set it up",
  widget: "Add widget",
  zoho_crm: "Create in Zoho CRM",
  zoho_mail: "Send with Zoho Mail",
  zoho_cliq: "Post in Zoho Cliq",
  gmail_send: "Send with Gmail",
  gcal_event: "Add to Google Calendar",
  edit_item: "Apply change",
  delete_item: "Delete",
};
const OPEN: Record<ChatAction["kind"], string> = {
  task: "Open to-do",
  tasks: "Open to-dos",
  journal: "Open journal entry",
  note: "Open note",
  feed: "Open feed",
  email_draft: "Open",
  youdo: "Open YouDo",
  widget: "Open widgets",
  zoho_crm: "Open in Zoho",
  zoho_mail: "Open Sent in Zoho",
  zoho_cliq: "Open Zoho Cliq",
  gmail_send: "Open Sent in Gmail",
  gcal_event: "Open in Google Calendar",
  edit_item: "Open it",
  delete_item: "Open the list",
};
const THING = { task: "to-do", note: "note", journal: "journal entry" } as const;
const isChange = (k: ChatAction["kind"]) => k === "edit_item" || k === "delete_item";
const THINGS = { task: "to-dos", note: "notes", journal: "journal entries" } as const;
const GROUP = { today: "today’s ", overdue: "overdue ", upcoming: "upcoming ", open: "unfinished ", done: "finished " } as const;
/** What a change or delete draft is about: “dentist”, or every overdue to-do. */
function about(a: Extract<ChatAction, { kind: "edit_item" | "delete_item" }>) {
  const words = a.target === "journal" ? dayText(a.match) : a.match;
  const group = a.scope ? GROUP[a.scope] : "";
  return `${group}${a.all ? THINGS[a.target] : THING[a.target]}${words ? `: “${words}”` : ""}`;
}

const isZoho = (k: ChatAction["kind"]) => k.startsWith("zoho_");
/** Drafts that act in another app: their button says exactly what will happen, and a finished one opens that app in a new tab. */
const isExternal = (k: ChatAction["kind"]) => isZoho(k) || isComposioDraft(k);

/** The heading and body a draft card shows (journal entries have no heading). */
function look(a: ChatAction): { title: string; preview: string } {
  switch (a.kind) {
    case "delete_item":
      return { title: `Delete ${about(a)}`, preview: a.target === "note" ? "In Trash you can restore it for 30 days." : "This can’t be undone." };
    case "edit_item": {
      const lines = [
        a.title !== undefined && `Title → ${a.title}`,
        a.due_date !== undefined && `Due → ${a.due_date ? dayText(a.due_date) : "no date"}`,
        a.remind_time !== undefined && `Reminder → ${a.remind_time ? clockLabel(a.remind_time) : "off"}`,
        a.recurrence !== undefined && `Repeats → ${a.recurrence ? recurrenceLabel(a.recurrence) : "no"}`,
        a.done !== undefined && (a.done ? "Mark as done" : "Mark as not done"),
        a.text !== undefined && `${a.append ? "Add" : "New text"}: ${a.text}`,
      ].filter(Boolean);
      return { title: `Change ${about(a)}`, preview: lines.join("\n") };
    }
    case "task":
      return { title: a.title, preview: a.description };
    case "tasks":
      return { title: a.title, preview: "" };
    case "journal":
      return { title: "", preview: stripRefs(a.body) };
    case "feed":
      return { title: a.title, preview: a.url };
    case "note":
      return { title: a.title, preview: a.body };
    case "zoho_crm": {
      const name = a.fields.Account_Name || [a.fields.First_Name, a.fields.Last_Name].filter(Boolean).join(" ");
      return {
        title: `${a.module.slice(0, -1)}: ${name}`,
        preview: Object.entries(a.fields)
          .filter(([k, v]) => v && k !== "Account_Name")
          .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
          .join("\n"),
      };
    }
    case "zoho_mail":
    case "gmail_send":
    case "email_draft":
      return { title: a.subject, preview: a.to ? `To ${a.to}\n\n${a.body}` : a.body };
    case "youdo":
      return { title: a.title, preview: [youDoWhen(a), a.reads.length ? `Reads: ${readsLabel(a.reads)}` : "", a.deliver === "note" ? "Saves a note" : "", "", a.instruction].filter((l, i) => l || i === 3).join("\n") };
    case "widget":
      return { title: "", preview: "" }; // drawn as the widget itself
    case "zoho_cliq":
      return { title: `#${a.channel.replace(/^#/, "")}`, preview: a.text };
    case "gcal_event":
      return { title: a.title, preview: [`${dateLabel(a.date)}, ${eventTimeLabel(a)}`, a.location, a.description].filter(Boolean).join("\n") };
  }
}

const dateLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};

/** The to-dos of a list draft. Before it is saved each has a checkbox, so the person can leave some out. */
function TaskChecklist({ items, picked, onChange }: { items: ListDraftItem[]; picked: number[] | null; onChange?: (picked: number[]) => void }) {
  const on = (i: number) => !picked || picked.includes(i);
  const count = picked?.length ?? items.length;
  return (
    <div className="mt-2">
      {onChange && (
        <div className="mb-1 flex items-center justify-between gap-3 text-[13px] text-fg-muted">
          <span>{`${count} of ${items.length} selected`}</span>
          <button type="button" className="rounded-ctl px-2 py-1 font-medium text-ink hover:bg-hover" onClick={() => onChange(count === items.length ? [] : items.map((_, i) => i))}>
            {count === items.length ? "Select none" : "Select all"}
          </button>
        </div>
      )}
      <ul className="m-0 max-h-80 list-none divide-y divide-line overflow-y-auto rounded-r2 border border-line p-0">
        {items.map((it, i) => {
          const due = draftDue(it.due_date ?? null, it.recurrence ?? null);
          const meta = [due ? dateLabel(due) : "No date", due && it.remind_time ? clockLabel(it.remind_time) : "", it.recurrence ? recurrenceLabel(it.recurrence) : "", it.description?.split("\n")[0] ?? ""].filter(Boolean).join(" · ");
          const text = (
            <span className="min-w-0">
              <span className="block break-words text-[14px]">{it.title}</span>
              <small className="block truncate text-fg-muted">{meta}</small>
            </span>
          );
          return (
            <li key={i}>
              {onChange ? (
                <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 hover:bg-hover">
                  <input type="checkbox" className="mt-1 accent-ink" checked={on(i)} onChange={() => onChange(items.flatMap((_, j) => ((j === i ? !on(j) : on(j)) ? [j] : [])))} />
                  {text}
                </label>
              ) : (
                <div className="px-3 py-2">{text}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * The drafts the assistant prepared from one message (a journal entry, to-dos, notes…). Nothing is saved until the person
 * presses Create on a draft, or "Create all". Created drafts turn into links to the saved item.
 */
export default function ChatActionProposal({
  proposals,
  messageId,
  chatId,
  onAsk,
}: {
  proposals: ChatProposal[];
  messageId: string;
  chatId: string;
  /** Sends a message in this chat (the one-tap changes under the latest email). */
  onAsk?: (text: string) => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<number | "all" | null>(null);
  const [chosen, setChosen] = useState<Record<number, string[]>>({});
  /** Per draft: the fields the person changed on the card, and which cards are open for changes. */
  const [edits, setEdits] = useState<Record<number, Record<string, string>>>({});
  const [editing, setEditing] = useState<number[]>([]);
  const [copied, setCopied] = useState<number | null>(null);
  const [error, setError] = useState("");
  /** Per list draft: the to-dos still ticked. A list that isn't here is taken whole. */
  const [picked, setPicked] = useState<Record<number, number[]>>({});
  // "Create all" skips drafts with their own button: changes, deletions, and anything sent outside the app.
  const pending = proposals.filter((p) => !p.created && !needsOwnButton(p.action.kind) && picked[p.index]?.length !== 0);

  async function copyEmail(index: number, m: { subject: string; body: string }) {
    try {
      await navigator.clipboard.writeText(`${m.subject}\n\n${m.body}`);
      setCopied(index);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("Couldn’t copy to the clipboard.");
    }
  }

  async function create(which: number | "all", targetIds?: string[]) {
    setBusy(which);
    setError("");
    try {
      const res = await fetch("/api/v1/ai/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messageId, which, today: isoDate(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, items: picked, edits, ...(targetIds ? { targetIds } : {}) }),
      });
      reportApi("POST", "/api/v1/ai/actions", res);
      const out = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(out?.error ?? "Couldn’t create that item.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.chats.messages(chatId) }),
        qc.invalidateQueries({ queryKey: qk.notes.all }),
        qc.invalidateQueries({ queryKey: qk.tasks.all }),
        qc.invalidateQueries({ queryKey: qk.journal.all }),
        qc.invalidateQueries({ queryKey: qk.chatShow.all }),
        qc.invalidateQueries({ queryKey: qk.youdo.all }),
        qc.invalidateQueries({ queryKey: qk.widgets.all }),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t create that item.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Drafts to review">
      {proposals.map((p) => {
        const original = p.action;
        const open = !p.created && (editing.includes(p.index) || needsAddress(original));
        const changed = applyDraftEdit(original, edits[p.index]);
        const a = changed ?? original;
        const { title, preview } = look(a);
        const targets = chosen[p.index] ?? [];
        const canEdit = !p.created && draftFields(original).length > 0;
        return (
          <section
            key={p.index}
            className="rounded-r3 border bg-raised p-4 text-ink"
            aria-label={`${LABEL[a.kind]} draft`}
          >
            <p className="m-0 flex items-center gap-2 text-[13px] font-medium text-ink-2">
              <span className="grid size-7 place-items-center rounded-ctl bg-hover text-[12px] text-ink-2">
                <FA icon={ICON[a.kind]} />
              </span>
              {isChange(a.kind)
                ? p.created
                  ? a.kind === "edit_item"
                    ? `Changed${p.created.count ? ` ${p.created.count}` : ""}`
                    : `Deleted${p.created.count ? ` ${p.created.count}` : ""}`
                  : `${WHERE[a.kind]} · needs your OK`
                : p.created
                  ? isExternal(a.kind)
                    ? `Done in ${WHERE[a.kind]}`
                    : `Saved to ${WHERE[a.kind]}`
                  : `${WHERE[a.kind]} · draft`}
            </p>
            {open && <DraftForm id={`${messageId}-${p.index}`} action={original} values={edits[p.index] ?? {}} onChange={(v) => setEdits((c) => ({ ...c, [p.index]: v }))} />}
            {open && !changed && edits[p.index] && <p className="mt-2 text-[13px] text-fg-muted">Fill in the fields above to go on.</p>}
            {!open && title && <p className="mt-2 font-semibold">{title}</p>}
            {!open && preview && <p className={`mt-1 whitespace-pre-wrap break-words text-sm text-fg-muted ${isEmailDraft(a.kind) ? "" : "line-clamp-6"}`}>{preview}</p>}
            {a.kind === "widget" && <WidgetDraft widget={a} onChange={p.created ? undefined : (w) => setEdits((c) => ({ ...c, [p.index]: { [WIDGET_EDIT]: JSON.stringify(w) } }))} />}
            {a.kind === "tasks" && (
              <TaskChecklist
                items={a.items}
                picked={p.created ? null : (picked[p.index] ?? null)}
                onChange={p.created ? undefined : (next) => setPicked((c) => ({ ...c, [p.index]: next }))}
              />
            )}
            {!open && a.kind === "task" && (
              <>
                <p className="mt-2 block w-fit rounded-pill bg-hover px-2.5 py-0.5 text-[12.5px] text-ink-2">
                  {(() => {
                    const due = draftDue(a.due_date, a.recurrence ?? null);
                    return due ? `${a.recurrence ? "Starts" : "Due"} ${dateLabel(due)}${a.remind_time ? `, ${clockLabel(a.remind_time)}` : ""}` : "No due date";
                  })()}
                </p>
                {a.recurrence && (
                  <p className="mt-1.5 block w-fit rounded-pill bg-hover px-2.5 py-0.5 text-[12.5px] text-ink-2">
                    ↻ {recurrenceLabel(a.recurrence)}
                  </p>
                )}
              </>
            )}
            {!open && a.kind === "journal" && (
              <p className="mt-2 block w-fit rounded-pill bg-hover px-2.5 py-0.5 text-[12.5px] text-ink-2">For {dateLabel(a.entry_date)}</p>
            )}
            {isChange(a.kind) && !p.created && (
              <TargetPicker
                messageId={messageId}
                index={p.index}
                many={(a.kind === "edit_item" || a.kind === "delete_item") && a.all === true}
                picked={targets}
                onPick={(ids) => setChosen((c) => ({ ...c, [p.index]: ids }))}
              />
            )}
            {p.created && a.kind === "delete_item" ? null : p.created ? (
              <a
                className="btn btn-secondary btn-sm mt-3 inline-flex h-9 px-4 text-[13px]"
                href={p.created.path}
                {...(isExternal(a.kind) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {OPEN[a.kind]}
              </a>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {a.kind === "email_draft" ? (
                  <>
                    <a className="btn btn-primary btn-sm inline-flex h-9 px-4 text-[13px]" href={mailtoLink(a)}>
                      {CREATE[a.kind]}
                    </a>
                    <button type="button" className="btn btn-secondary btn-sm h-9 px-4 text-[13px]" onClick={() => void copyEmail(p.index, a)}>
                      {copied === p.index ? "Copied" : "Copy"}
                    </button>
                  </>
                ) : (
                  <button
                    className="btn btn-primary btn-sm h-9 px-4 text-[13px]"
                    disabled={busy !== null || !changed || needsAddress(a) || (isChange(a.kind) && !targets.length) || picked[p.index]?.length === 0}
                    onClick={() => create(p.index, targets.length ? targets : undefined)}
                  >
                    {busy === p.index
                      ? isChange(a.kind)
                        ? "Working…"
                        : isZoho(a.kind)
                          ? "Sending to Zoho…"
                          : isComposioDraft(a.kind)
                            ? `Sending to ${WHERE[a.kind]}…`
                            : "Creating…"
                      : a.kind === "tasks"
                        ? `Add ${draftSummary([p], picked) || "to-dos"}`
                        : targets.length > 1
                          ? `${a.kind === "delete_item" ? "Delete" : "Change"} ${targets.length} items`
                          : CREATE[a.kind]}
                  </button>
                )}
                {canEdit && !needsAddress(original) && (
                  <button type="button" className="btn btn-secondary btn-sm h-9 px-4 text-[13px]" disabled={open && !changed} onClick={() => setEditing((c) => (open ? c.filter((x) => x !== p.index) : [...c, p.index]))}>
                    {open ? "Done" : "Edit"}
                  </button>
                )}
              </div>
            )}
            {!p.created && onAsk && isEmailDraft(a.kind) && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Change this email">
                {EMAIL_TWEAKS.map((t) => (
                  <button key={t.label} type="button" className="rounded-pill border px-3 py-1 text-[13px] text-ink-2 hover:bg-hover hover:text-ink" onClick={() => onAsk(t.ask)}>
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
      {pending.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button className="btn btn-primary" disabled={busy !== null} onClick={() => create("all")}>
            {busy === "all" ? "Creating…" : "Create all"}
          </button>
          <span className="text-[13px] text-fg-muted">{draftSummary(pending, picked)}</span>
        </div>
      )}
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
