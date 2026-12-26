import { requestReplan } from "@/features/notifications/useNotificationSync";
import { openWeb } from "@/lib/webSheet";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, Share, View } from "react-native";
import { readsLabel, youDoWhen } from "@untitled/logic/youdo";
import { clockLabel, draftDue, recurrenceLabel } from "@untitled/logic";
import { applyDraftEdit, draftFields, draftSummary, EMAIL_TWEAKS, eventTimeLabel, isEmailDraft, mailtoLink, needsAddress, needsOwnButton, stripRefs, WIDGET_EDIT, type ChatAction, type ChatProposal, type ListDraftItem, type ShowItem } from "@untitled/validation";

import { WidgetDraft } from "@/features/widgets/WidgetDraft";
import { syncWidgets } from "@/features/widgets/sync";
import { DraftForm } from "./DraftForm";
import { ShownItems } from "../shown/ShownItems";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/ui/Markdown";
import { Palette, Radius, themedStyles, Neutral } from "@/constants/theme";
import { api, errorMessage } from "@/lib/api";
import { isoDate } from "@/lib/dates";
import { qk } from "@/lib/queryKeys";

/** What the assistant did besides talking: cards showing the person's own items, and drafts waiting for them to tap Create. */
export function ChatToolCalls({
  shows,
  proposals,
  messageId,
  chatId,
  onAsk,
}: {
  shows: ShowItem[];
  proposals: ChatProposal[];
  messageId?: string;
  chatId?: string | null;
  /** Sends a message in this chat (the one-tap changes under the latest email). */
  onAsk?: (text: string) => void;
}) {
  return (
    <>
      {shows.length ? <ShownItems shows={shows} /> : null}
      {proposals.length && messageId && chatId ? <Drafts proposals={proposals} messageId={messageId} chatId={chatId} onAsk={onAsk} /> : null}
    </>
  );
}

const KIND = {
  journal: { tone: "violet", icon: "book-open", label: "journal entry", where: "Journal", href: "/journal" },
  task: { tone: "amber", icon: "list-check", label: "to-do", where: "To-do", href: "/todo" },
  tasks: { tone: "amber", icon: "list-check", label: "to-dos", where: "To-do", href: "/todo" },
  note: { tone: "blue", icon: "pen-to-square", label: "note", where: "Notes", href: "/notes" },
  feed: { tone: "sand", icon: "rss", label: "feed", where: "Reader", href: "/workspace" },
  email_draft: { tone: "blue", icon: "envelope", label: "email", where: "Email", href: "", create: "Open in mail app" },
  widget: { tone: "green", icon: "table-columns", label: "widget", where: "Widgets", href: "/workspace?view=workspace", create: "Add widget" },
  youdo: { tone: "amber", icon: "bolt", label: "YouDo", where: "YouDo", href: "/profile?section=youdo", create: "Set it up" },
  // Zoho drafts act outside the app, so their button says what will happen and a finished one opens the Zoho page (an address, not a screen).
  zoho_crm: { tone: "clay", icon: "address-card", label: "record", where: "Zoho CRM", href: "", create: "Create in Zoho CRM" },
  zoho_mail: { tone: "clay", icon: "envelope", label: "email", where: "Zoho Mail", href: "", create: "Send with Zoho Mail" },
  zoho_cliq: { tone: "clay", icon: "comments", label: "message", where: "Zoho Cliq", href: "", create: "Post in Zoho Cliq" },
  // Gmail, Google Calendar and Google Drive (Google sign-in) also act outside the app, the same way.
  gmail_send: { tone: "blue", icon: "envelope", label: "email", where: "Gmail", href: "", create: "Send with Gmail", open: "Open Sent in Gmail" },
  gcal_event: { tone: "blue", icon: "calendar-days", label: "event", where: "Google Calendar", href: "", create: "Add to Google Calendar", open: "Open in Google Calendar" },
  // Changing or deleting what the person already has: they pick the real item on the card, then press their own button.
  edit_item: { tone: "sand", icon: "pen-to-square", label: "change", where: "Change", href: "", create: "Apply change" },
  delete_item: { tone: "clay", icon: "trash-can", label: "deletion", where: "Delete", href: "", create: "Delete" },
} as const;
// Where "Open it" goes in the app after a change (the app has the lists; a single item opens from there).
const TARGET_HREF = { task: "/todo", note: "/notes", journal: "/journal" } as const;
const THING = { task: "to-do", note: "note", journal: "journal entry" } as const;
const isChange = (k: ChatAction["kind"]) => k === "edit_item" || k === "delete_item";
const THINGS = { task: "to-dos", note: "notes", journal: "journal entries" } as const;
const GROUP = { today: "today’s ", overdue: "overdue ", upcoming: "upcoming ", open: "unfinished ", done: "finished " } as const;
/** What a change or delete draft is about: “dentist”, or every overdue to-do. */
function about(a: Extract<ChatAction, { kind: "edit_item" | "delete_item" }>) {
  const words = a.target === "journal" ? dateLabel(a.match) : a.match;
  const group = a.scope ? GROUP[a.scope] : "";
  return `${group}${a.all ? THINGS[a.target] : THING[a.target]}${words ? `: “${words}”` : ""}`;
}
type Target = { id: string; title: string; hint: string };

/** The heading and body of a draft card (journal entries have no heading). */
function look(a: ChatAction): { title: string; preview: string } {
  switch (a.kind) {
    case "delete_item":
      return { title: `Delete ${about(a)}`, preview: a.target === "note" ? "In Trash you can restore it for 30 days." : "This can’t be undone." };
    case "edit_item": {
      const lines = [
        a.title !== undefined && `Title → ${a.title}`,
        a.due_date !== undefined && `Due → ${a.due_date ? dateLabel(a.due_date) : "no date"}`,
        a.remind_time !== undefined && `Reminder → ${a.remind_time ? clockLabel(a.remind_time) : "off"}`,
        a.recurrence !== undefined && `Repeats → ${a.recurrence ? recurrenceLabel(a.recurrence) : "no"}`,
        a.done !== undefined && (a.done ? "Mark as done" : "Mark as not done"),
        a.text !== undefined && `${a.append ? "Add" : "New text"}: ${a.text}`,
      ].filter(Boolean);
      return { title: `Change ${about(a)}`, preview: lines.join("\n\n") };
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
      const lines = Object.entries(a.fields).filter(([k, v]) => v && k !== "Account_Name").map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`);
      return { title: `${a.module.slice(0, -1)}: ${name}`, preview: lines.join("\n\n") };
    }
    case "zoho_mail":
    case "gmail_send":
    case "email_draft":
      return { title: a.subject, preview: a.to ? `To ${a.to}\n\n${a.body}` : a.body };
    case "youdo":
      return { title: a.title, preview: [youDoWhen(a), a.reads.length ? `Reads: ${readsLabel(a.reads)}` : "", a.deliver === "note" ? "Saves a note" : "", a.instruction].filter(Boolean).join("\n\n") };
    case "widget":
      return { title: "", preview: "" }; // drawn as the widget itself
    case "zoho_cliq":
      return { title: `#${a.channel.replace(/^#/, "")}`, preview: a.text };
    case "gcal_event":
      return { title: a.title, preview: [`${dateLabel(a.date)}, ${eventTimeLabel(a)}`, a.location, a.description].filter(Boolean).join("\n\n") };
  }
}

const dateLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};

/** The to-dos of a list draft. Before it is saved each has a checkbox, so the person can leave some out. */
function TaskChecklist({ items, picked, onChange }: { items: ListDraftItem[]; picked: number[] | null; onChange?: (picked: number[]) => void }) {
  const on = (i: number) => !picked || picked.includes(i);
  const count = picked?.length ?? items.length;
  return (
    <View>
      {onChange ? (
        <View style={styles.listHead}>
          <AppText variant="small" color={Palette.fgMuted}>{`${count} of ${items.length} selected`}</AppText>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => onChange(count === items.length ? [] : items.map((_, i) => i))}>
            <AppText variant="bodyStrong">{count === items.length ? "Select none" : "Select all"}</AppText>
          </Pressable>
        </View>
      ) : null}
      {items.map((it, i) => {
        const due = draftDue(it.due_date ?? null, it.recurrence ?? null);
        const meta = [due ? dateLabel(due) : "No date", due && it.remind_time ? clockLabel(it.remind_time) : "", it.recurrence ? recurrenceLabel(it.recurrence) : "", it.description?.split("\n")[0] ?? ""].filter(Boolean).join(" · ");
        return (
          <Pressable
            key={i}
            accessibilityRole={onChange ? "checkbox" : "text"}
            accessibilityState={onChange ? { checked: on(i) } : undefined}
            accessibilityLabel={`${it.title}, ${meta}`}
            disabled={!onChange}
            onPress={() => onChange?.(items.flatMap((_, j) => ((j === i ? !on(j) : on(j)) ? [j] : [])))}
            style={styles.listRow}
          >
            {onChange ? (
              <View style={[styles.tick, on(i) ? styles.tickOn : null]}>{on(i) ? <Icon name="check" size={11} color={Palette.onDark} /> : null}</View>
            ) : null}
            <View style={styles.listText}>
              <AppText variant="body">{it.title}</AppText>
              <AppText variant="small" color={Palette.fgMuted} numberOfLines={1}>{meta}</AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Which of the person's own items a change or delete draft means: one of a few, or (with `many`) a ticked list to untick from. The list is read by the server as them; nothing about it went to the AI. */
function TargetPicker({ messageId, index, many, picked, onPick }: { messageId: string; index: number; many: boolean; picked: string[]; onPick: (ids: string[]) => void }) {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api
      .post<{ targets: Target[] }>("/api/v1/ai/actions/targets", { messageId, which: index, today: isoDate() })
      .then((j) => {
        if (!live) return;
        setTargets(j.targets);
        if (many || j.targets.length === 1) onPick(j.targets.map((t) => t.id));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- looked up once per card
  }, [messageId, index]);
  if (failed) return <AppText variant="small" color={Palette.clayFg}>Couldn’t look that up. Try again in a moment.</AppText>;
  if (!targets) return <AppText variant="small" color={Palette.fgMuted}>Looking for it…</AppText>;
  if (!targets.length) return <AppText variant="small" color={Palette.fgMuted}>I couldn’t find a match in your items. Say which one you mean and ask again.</AppText>;
  return (
    <View style={styles.targets} accessibilityRole={many ? undefined : "radiogroup"}>
      <View style={many ? styles.listHead : null}>
        <AppText variant="small" color={Palette.fgMuted}>{many ? `${picked.length} of ${targets.length} selected` : targets.length === 1 ? "This one:" : "Which one?"}</AppText>
        {many && targets.length > 1 ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => onPick(picked.length === targets.length ? [] : targets.map((t) => t.id))}>
            <AppText variant="bodyStrong">{picked.length === targets.length ? "Select none" : "Select all"}</AppText>
          </Pressable>
        ) : null}
      </View>
      {targets.map((t) => {
        const on = picked.includes(t.id);
        return (
        <Pressable
          key={t.id}
          accessibilityRole={many ? "checkbox" : "radio"}
          accessibilityState={many ? { checked: on } : { selected: on }}
          onPress={() => onPick(!many ? [t.id] : on ? picked.filter((x) => x !== t.id) : [...picked, t.id])}
          style={[styles.target, { borderColor: on ? Palette.fg : Neutral.line }]}
        >
          <AppText variant="bodyStrong" numberOfLines={1}>{t.title}</AppText>
          <AppText variant="small" color={Palette.fgMuted} numberOfLines={1}>{t.hint.replace(/\d{4}-\d\d-\d\d/, dateLabel)}</AppText>
        </Pressable>
        );
      })}
    </View>
  );
}

/** The day, time and repeat a to-do draft will be saved with (the same words as the web's card). */
function DueLine({ action: a, color }: { action: Extract<ChatAction, { kind: "task" }>; color: string }) {
  const due = draftDue(a.due_date, a.recurrence ?? null);
  return (
    <AppText variant="small" color={color}>
      {due ? `${a.recurrence ? "Starts" : "Due"} ${dateLabel(due)}${a.remind_time ? `, ${clockLabel(a.remind_time)}` : ""}` : "No due date"}
      {a.recurrence ? `  ·  ${recurrenceLabel(a.recurrence)}` : ""}
    </AppText>
  );
}

/**
 * The drafts the assistant prepared (journal entry, to-dos, notes). Nothing is saved until the person taps Create; the server
 * (POST /api/v1/ai/actions) does the creating, exactly as for the web chat.
 */
function Drafts({ proposals, messageId, chatId, onAsk }: { proposals: ChatProposal[]; messageId: string; chatId: string; onAsk?: (text: string) => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<number | "all" | null>(null);
  const [chosen, setChosen] = useState<Record<number, string[]>>({});
  /** Per draft: the fields the person changed on the card, and which cards are open for changes. */
  const [edits, setEdits] = useState<Record<number, Record<string, string>>>({});
  const [editing, setEditing] = useState<number[]>([]);
  const [error, setError] = useState("");
  /** Per list draft: the to-dos still ticked. A list that isn't here is taken whole. */
  const [picked, setPicked] = useState<Record<number, number[]>>({});
  // "Create all" skips drafts with their own button: changes, deletions, and anything sent outside the app.
  const pending = proposals.filter((p) => !p.created && !needsOwnButton(p.action.kind) && picked[p.index]?.length !== 0);

  async function create(which: number | "all", targetIds?: string[]) {
    setBusy(which);
    setError("");
    try {
      await api.post("/api/v1/ai/actions", { messageId, which, today: isoDate(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, items: picked, edits, ...(targetIds ? { targetIds } : {}) });
      // A new or changed to-do may carry a reminder time: plan the phone's reminders again.
      requestReplan();
      void syncWidgets({ force: true }).catch(() => undefined);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["chat-messages", chatId] }),
        qc.invalidateQueries({ queryKey: qk.notes }),
        qc.invalidateQueries({ queryKey: qk.tasks }),
        qc.invalidateQueries({ queryKey: qk.journal }),
        qc.invalidateQueries({ queryKey: qk.youdo }),
        qc.invalidateQueries({ queryKey: qk.widgets }),
      ]);
    } catch (e) {
      setError(errorMessage(e, "Couldn’t create that item."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.drafts} accessibilityLabel="Drafts to review">
      {proposals.map((p) => {
        const original = p.action;
        const open = !p.created && (editing.includes(p.index) || needsAddress(original));
        const changed = applyDraftEdit(original, edits[p.index]);
        const a = changed ?? original;
        const targets = chosen[p.index] ?? [];
        const k = KIND[a.kind];
        const t = Neutral;
        const { title, preview } = look(a);
        return (
          <View
            key={p.index}
            accessibilityLabel={`${k.label} draft`}
            style={[styles.draft, { backgroundColor: t.bg, borderColor: t.line }]}
          >
            <View style={styles.draftHead}>
              <View style={styles.draftIcon}>
                <Icon name={k.icon} size={12} color={t.fg} />
              </View>
              <AppText variant="label" color={t.fg}>
                {isChange(a.kind) ? (p.created ? `${a.kind === "edit_item" ? "Changed" : "Deleted"}${p.created.count ? ` ${p.created.count}` : ""}` : `${k.where} · needs your OK`) : p.created ? `Saved to ${k.where}` : `${k.where} · draft`}
              </AppText>
            </View>
            {open ? <DraftForm action={original} values={edits[p.index] ?? {}} onChange={(v) => setEdits((c) => ({ ...c, [p.index]: v }))} /> : null}
            {open && !changed && edits[p.index] ? <AppText variant="small" color={Palette.fgMuted}>Fill in the fields above to go on.</AppText> : null}
            {!open && title ? <AppText variant="bodyStrong">{title}</AppText> : null}
            {!open && preview ? <Markdown text={preview.length > 600 && !isEmailDraft(a.kind) ? `${preview.slice(0, 600)}…` : preview} color={Palette.fgMuted} /> : null}
            {a.kind === "widget" ? <WidgetDraft widget={a} onChange={p.created ? undefined : (w) => setEdits((c) => ({ ...c, [p.index]: { [WIDGET_EDIT]: JSON.stringify(w) } }))} /> : null}
            {a.kind === "tasks" ? (
              <TaskChecklist
                items={a.items}
                picked={p.created ? null : (picked[p.index] ?? null)}
                onChange={p.created ? undefined : (next) => setPicked((c) => ({ ...c, [p.index]: next }))}
              />
            ) : null}
            {!open && a.kind === "task" ? <DueLine action={a} color={t.fg} /> : null}
            {!open && a.kind === "journal" ? (
              <AppText variant="small" color={t.fg}>
                For {dateLabel(a.entry_date)}
              </AppText>
            ) : null}
            {isChange(a.kind) && !p.created ? (
              <TargetPicker messageId={messageId} index={p.index} many={(a.kind === "edit_item" || a.kind === "delete_item") && a.all === true} picked={targets} onPick={(ids) => setChosen((c) => ({ ...c, [p.index]: ids }))} />
            ) : null}
            {p.created && a.kind === "delete_item" ? null : p.created ? (
              <Button
                title={isChange(a.kind) ? "Open it" : k.href ? `Open ${k.label}` : "open" in k ? k.open : "Open in Zoho"}
                kind="secondary"
                onPress={() => (a.kind === "tasks" ? router.navigate({ pathname: "/todo", params: { v: "inbox", n: String(Date.now()) } }) : a.kind === "edit_item" ? router.navigate(TARGET_HREF[a.target]) : k.href ? router.navigate(k.href) : openWeb(p.created!.path))}
                style={styles.draftBtn}
              />
            ) : (
              <View style={styles.buttons}>
                {a.kind === "email_draft" ? (
                  <>
                    <Button title={KIND.email_draft.create} onPress={() => void Linking.openURL(mailtoLink(a)).catch(() => setError("No mail app is set up on this phone. Use Share instead."))} style={styles.draftBtn} />
                    <Button title="Share" kind="secondary" onPress={() => void Share.share({ title: a.subject, message: `${a.subject}\n\n${a.body}` }).catch(() => undefined)} style={styles.draftBtn} />
                  </>
                ) : (
                  <Button
                    title={a.kind === "tasks" ? `Add ${draftSummary([p], picked) || "to-dos"}` : targets.length > 1 ? `${a.kind === "delete_item" ? "Delete" : "Change"} ${targets.length} items` : "create" in k ? k.create : `Create ${k.label}`}
                    loading={busy === p.index}
                    disabled={busy !== null || !changed || needsAddress(a) || (isChange(a.kind) && !targets.length) || picked[p.index]?.length === 0}
                    onPress={() => void create(p.index, targets.length ? targets : undefined)}
                    style={styles.draftBtn}
                  />
                )}
                {draftFields(original).length > 0 && !needsAddress(original) ? (
                  <Button title={open ? "Done" : "Edit"} kind="secondary" disabled={open && !changed} onPress={() => setEditing((c) => (open ? c.filter((x) => x !== p.index) : [...c, p.index]))} style={styles.draftBtn} />
                ) : null}
              </View>
            )}
            {!p.created && onAsk && isEmailDraft(a.kind) ? (
              <View style={styles.buttons}>
                {EMAIL_TWEAKS.map((t) => (
                  <Pressable key={t.label} accessibilityRole="button" onPress={() => onAsk(t.ask)} style={styles.tweak}>
                    <AppText variant="small" color={Palette.fgMuted}>{t.label}</AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {pending.length > 1 ? (
        <>
          <AppText variant="small" color={Palette.fgMuted}>{draftSummary(pending, picked)}</AppText>
          <Button title="Create all" loading={busy === "all"} disabled={busy !== null} onPress={() => void create("all")} />
        </>
      ) : null}
      {error ? <Banner kind="error">{error}</Banner> : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  drafts: { gap: 10, marginTop: 4 },
  draft: { gap: 6, padding: 14, borderRadius: Radius.r2, borderWidth: 1 },
  draftHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  draftIcon: { width: 24, height: 24, borderRadius: Radius.pill, backgroundColor: Palette.glassHi, alignItems: "center", justifyContent: "center" },
  targets: { gap: 6, marginTop: 4 },
  target: { gap: 2, padding: 10, borderRadius: Radius.r2, borderWidth: 1 },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 },
  listRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 6 },
  listText: { flex: 1 },
  tick: { width: 22, height: 22, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.lineStrong, alignItems: "center", justifyContent: "center" },
  tickOn: { backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  tweak: { minHeight: 40, justifyContent: "center", paddingHorizontal: 14, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.line },
  draftBtn: { alignSelf: "flex-start", minHeight: 40, marginTop: 4 },
}));
