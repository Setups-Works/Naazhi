"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon as FA } from "@/components/ui/Icon";
import {
  faArrowUpRightFromSquare,
  faClockRotateLeft,
  faClone,
  faCommentDots,
  faCopy,
  faDownload,
  faEllipsis,
  faEraser,
  faPaperclip,
  faPen,
  faPlus,
  faShareNodes,
  faThumbtack,
  faTrash,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { api } from "../../lib/api/client";
import { qk } from "../../lib/query/keys";
import { ageShort, prettyTitle } from "../../lib/chat";
import { safeName } from "../../lib/notes";
import { parseChatActions } from "../../lib/chat-actions";
import { NO_AI } from "../../lib/ai";
import type { Attachment, Chat, Message } from "../../lib/workspace";
import { useRealtimeInvalidate } from "../../hooks/useRealtimeInvalidate";
import { useAiProviders } from "../../features/ai/useAiProviders";
import Menu, { MenuItem, MenuLabel, MenuSeparator } from "../ui/Menu";
import { useConfirm, usePrompt } from "../ui/Confirm";
import AttachmentImage from "../ui/AttachmentImage";
import AudioWave from "../ui/AudioWave";
import Markdown from "./Markdown";
import Composer from "./chat/Composer";
import ShareDialog from "./chat/ShareDialog";
import { internalPath } from "../../lib/hosts";
import { ChatLayout, ChatMessage, ChatMessageBubble, ChatMessageList, ChatMessageMetadata, ChatSystemMessage, ChatTokenizedText, ChatToolCalls } from "./chat/kit";
import AiPlanPrompt from "../../features/billing/AiPlanPrompt";
import { canRedo } from "@untitled/validation";
import { REPLY_MODES } from "@untitled/logic";
import { OutgoingMessage, type Outgoing } from "./chat/Thinking";
import { useReply } from "../../features/ai/useReply";
import ChatMessageActions from "./chat/ChatMessageActions";
import EditMessage from "./chat/EditMessage";
import Sources from "./chat/web/Sources";
import StreamingReply from "./chat/StreamingReply";
import { useStickToEnd } from "../../features/ai/useStickToEnd";
import FollowUps from "./chat/FollowUps";
import StopReply from "./chat/StopReply";

const CHAT_KEY = "up_widget_chat";
const MSG_COLS = "id,role,body,created_at,attachments";
const CHAT_COLS = "id,title,updated_at,pinned,folder_id,last_read_at,share_token,parent_id,parent_message_id";
const SUGGESTIONS = ["What’s on my plate today?", "Add a to-do: call the dentist tomorrow", "Help me write a journal entry"];

const readChat = () => {
  try {
    return window.localStorage.getItem(CHAT_KEY);
  } catch {
    return null;
  }
};
const saveChat = (id: string | null) => {
  try {
    if (id) window.localStorage.setItem(CHAT_KEY, id);
    else window.localStorage.removeItem(CHAT_KEY);
  } catch {
    /* storage unavailable: the conversation just won't be remembered */
  }
};

/**
 * Helpdesk-style assistant: a bubble in the bottom-right corner of every dashboard page (except the full chat page) that opens a
 * small conversation panel. It uses the same chats, messages, composer and AI route as the chat page, so everything the chat page
 * does (attachments, voice notes, choosing the AI, history, rename, pin, share, export, clear, delete) works here too, and a
 * conversation started here continues there ("Open in full chat").
 */
export default function ChatWidget() {
  const pathname = usePathname();
  const hidden = internalPath(pathname).startsWith("/dashboard/chat");
  const sb = useMemo(api, []);
  const qc = useQueryClient();
  const { providers, provider, select: selectProvider } = useAiProviders();
  const { ask, dialog: confirmDialog } = useConfirm();
  const { prompt, dialog: promptDialog } = usePrompt();
  const [open, setOpen] = useState(false);
  const [chatId, setChatId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  /** The message being sent, shown before the server has it. */
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const uid = useRef("");
  const endRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setChatId(readChat()), []);
  useEffect(() => {
    sb.auth.getUser().then(({ data }) => {
      uid.current = data.user?.id ?? "";
    });
  }, [sb]);

  const live = open && !hidden;
  const chatsQ = useQuery({
    queryKey: qk.chats.list,
    enabled: live,
    queryFn: async () => {
      const { data, error } = await sb.from("chats").select(CHAT_COLS).order("updated_at", { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as Chat[];
    },
  });
  const messages = useQuery({
    queryKey: qk.chats.messages(chatId ?? "none"),
    enabled: !!chatId && live,
    queryFn: async () => {
      const { data, error } = await sb.from("chat_messages").select(MSG_COLS).eq("chat_id", chatId!).order("created_at");
      if (error) throw error;
      return (data ?? []) as Message[];
    },
  });
  useRealtimeInvalidate("chats", [qk.chats.all]);
  useRealtimeInvalidate("chat_messages", [qk.chats.all]);

  const reload = () => qc.invalidateQueries({ queryKey: qk.chats.all });
  const { streaming, followUps, needsPlan, reply, stop, clearFollowUps } = useReply({ provider, onError: setErr, reload });

  const chats = chatsQ.data ?? [];
  const active = chats.find((c) => c.id === chatId) ?? null;
  const list = chatId ? (messages.data ?? []) : [];
  const sending = outgoing && !list.some((m) => m.id === outgoing.id) ? outgoing : null;
  const typing = streaming && streaming.chatId === chatId ? streaming : null;

  useStickToEnd(endRef, `${chatId}:${list.length}:${open}:${outgoing !== null}`, typing && `${typing.steps.length}${typing.text}`);

  // Opening a chat marks it read, as on the chat page.
  useEffect(() => {
    if (!live || !active || new Date(active.last_read_at) >= new Date(active.updated_at)) return;
    const now = new Date().toISOString();
    qc.setQueryData<Chat[]>(qk.chats.list, (old) => (old ?? []).map((c) => (c.id === active.id ? { ...c, last_read_at: now } : c)));
    sb.from("chats")
      .update({ last_read_at: now })
      .eq("id", active.id)
      .then(() => {});
  }, [live, active, qc, sb]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Escape belongs to an open menu or dialog first.
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=menu],[role=dialog][aria-modal=true]")) {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const paths = list.flatMap((m) => m.attachments.map((a) => a.path)).join("|");
  useEffect(() => {
    if (!paths) return setUrls({});
    let on = true;
    sb.storage
      .from("note-files")
      .createSignedUrls(paths.split("|"), 3600)
      .then(({ data }) => {
        if (on && data)
          setUrls(Object.fromEntries(data.filter((d) => d.path && d.signedUrl).map((d) => [d.path as string, d.signedUrl as string])));
      });
    return () => {
      on = false;
    };
  }, [sb, paths]);

  if (hidden) return null;

  const noAi = provider === NO_AI.id;
  const last = list[list.length - 1];
  const lastAnswer = last?.role === "assistant" ? last : undefined;
  const lastAsk = lastAnswer ? list[list.length - 2] : last;
  const mayRedo = !busy && !noAi && lastAsk?.role === "user" && (!lastAnswer || canRedo(lastAnswer.body));
  const replacing = typing !== null && !!streaming?.redo;

  async function send(text: string, files: File[], saved: () => void): Promise<boolean> {
    setBusy(true);
    setErr("");
    clearFollowUps();
    setOutgoing({ text, files: files.map((f) => f.name) });
    try {
      let id = chatId;
      if (!id) {
        const title = prettyTitle((text.split("\n")[0].trim() || files[0]?.name || "New chat").slice(0, 60));
        const { data, error } = await sb.from("chats").insert({ title }).select("id").single();
        if (error || !data) {
          setErr("Couldn’t start that chat.");
          return false;
        }
        id = data.id as string;
        setChatId(id);
        saveChat(id);
      }
      const atts: Attachment[] = [];
      for (const f of files) {
        const path = `${uid.current}/chat/${id}/${crypto.randomUUID()}-${safeName(f.name)}`;
        const { error } = await sb.storage.from("note-files").upload(path, f, { contentType: f.type || "application/octet-stream" });
        if (error) setErr(`Couldn’t upload ${f.name}.`);
        else atts.push({ path, name: f.name, type: f.type || "application/octet-stream", size: f.size });
      }
      const { data: msg, error } = await sb
        .from("chat_messages")
        .insert({ chat_id: id, role: "user", body: text || (atts.length ? "Attachment" : ""), attachments: atts })
        .select("id")
        .single();
      if (error || !msg) {
        setErr("Couldn’t send that message.");
        return false;
      }
      setOutgoing((o) => o && { ...o, id: msg.id as string });
      saved();
      const now = new Date().toISOString();
      await sb.from("chats").update({ updated_at: now, last_read_at: now }).eq("id", id);
      await reload();
      setOutgoing((o) => o && { ...o, asked: true });
      if (!noAi) await reply(id);
      return true;
    } finally {
      setOutgoing(null);
      setBusy(false);
    }
  }

  /** Sends the person's last message again with new words, in place of the answer it had. */
  async function resend(id: string, m: Message, text: string) {
    setBusy(true);
    setErr("");
    try {
      const { error } = await sb.from("chat_messages").update({ body: text }).eq("id", m.id);
      if (error) return setErr("Couldn’t change that message.");
      setEditing(null);
      await reload();
      await reply(id, { redo: true });
    } finally {
      setBusy(false);
    }
  }

  async function redo(id: string) {
    setBusy(true);
    setErr("");
    try {
      await reply(id, { redo: true });
    } finally {
      setBusy(false);
    }
  }

  function switchTo(id: string | null) {
    setChatId(id);
    saveChat(id);
    setErr("");
  }

  async function patch(p: Partial<Chat>) {
    if (!active) return;
    const { error } = await sb.from("chats").update(p).eq("id", active.id);
    if (error) setErr("Couldn’t save that change.");
    await reload();
  }

  async function rename() {
    if (!active) return;
    const t = await prompt({
      title: "Rename chat",
      label: "Chat name",
      initial: active.title,
      confirmLabel: "Save",
      validate: (v) => (v.length > 200 ? "Keep it under 200 characters." : null),
    });
    if (t) await patch({ title: t });
  }

  async function attachmentPaths(id: string) {
    const { data } = await sb.from("chat_messages").select("attachments").eq("chat_id", id);
    return (data ?? []).flatMap((m) => ((m.attachments as Attachment[]) ?? []).map((a) => a.path));
  }

  async function clear() {
    if (!active) return;
    const yes = await ask({
      title: "Clear this chat?",
      body: <>All messages in “{active.title}” will be deleted. The chat itself stays.</>,
      confirmLabel: "Clear messages",
      danger: true,
    });
    if (!yes) return;
    const files = await attachmentPaths(active.id);
    if (files.length) await sb.storage.from("note-files").remove(files);
    const { error } = await sb.from("chat_messages").delete().eq("chat_id", active.id);
    if (error) return setErr("Couldn’t clear that chat.");
    await reload();
  }

  async function remove() {
    if (!active) return;
    const yes = await ask({
      title: "Delete this chat?",
      body: <>“{active.title}” and all its messages will be permanently deleted.</>,
      confirmLabel: "Delete chat",
      danger: true,
    });
    if (!yes) return;
    const files = await attachmentPaths(active.id);
    if (files.length) await sb.storage.from("note-files").remove(files);
    const { error } = await sb.from("chats").delete().eq("id", active.id);
    if (error) return setErr("Couldn’t delete that chat.");
    switchTo(null);
    await reload();
  }

  async function duplicate() {
    if (!active) return;
    const { data: copy, error } = await sb
      .from("chats")
      .insert({ title: `${active.title} (copy)`.slice(0, 200), folder_id: active.folder_id })
      .select("id")
      .single();
    if (error || !copy) return setErr("Couldn’t duplicate that chat.");
    if (list.length) {
      const { error: e2 } = await sb
        .from("chat_messages")
        .insert(list.map((m) => ({ chat_id: copy.id, role: m.role, body: m.body, created_at: m.created_at })));
      if (e2) setErr("The chat was copied, but some messages couldn’t be.");
    }
    await reload();
    switchTo(copy.id as string);
  }

  const toMarkdown = () =>
    `# ${active?.title ?? "Chat"}\n\n` +
    list.map((m) => `**${m.role === "user" ? "You" : "Assistant"}** · ${new Date(m.created_at).toLocaleString()}\n\n${m.body}\n`).join("\n");

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(toMarkdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErr("Couldn’t copy to the clipboard.");
    }
  }

  function exportMarkdown() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toMarkdown()], { type: "text/markdown" }));
    a.download = `${(active?.title ?? "chat").replace(/[^\w\- ]+/g, "").trim() || "chat"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div
      data-no-swipe
      className="fixed bottom-4 right-4 z-40 flex font-sans text-fg flex-col items-end gap-3 max-[600px]:bottom-3 max-[600px]:right-3"
    >
      {confirmDialog}
      {promptDialog}
      {sharing && active && (
        <ShareDialog
          chat={active}
          sb={sb}
          onClose={() => setSharing(false)}
          onChange={(token) => qc.setQueryData<Chat[]>(qk.chats.list, (old) => (old ?? []).map((c) => (c.id === active.id ? { ...c, share_token: token } : c)))}
        />
      )}
      {open && (
        <section
          role="dialog"
          aria-label="Chat assistant"
          className="animate-glass-in flex h-[min(640px,calc(100dvh-110px))] w-[min(400px,calc(100vw-24px))] flex-col overflow-hidden rounded-r4 border border-line bg-page shadow-e4 motion-reduce:animate-none [html[data-motion=reduce]_&]:animate-none"
        >
          <header className="flex items-center gap-2 border-b border-line px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fill-dark text-on-dark" aria-hidden>
              <FA icon={faCommentDots} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-serif font-semibold text-[22px] leading-tight text-fg-strong">{active ? prettyTitle(active.title) : "Assistant"}</p>
              <p className="truncate text-xs text-fg-muted">
                {noAi ? "AI is off · messages are saved" : active ? `${list.length} ${list.length === 1 ? "message" : "messages"}` : "Ask anything or organise your day"}
              </p>
            </div>
            <button type="button" className="icon-btn" aria-label="New conversation" title="New conversation" onClick={() => switchTo(null)}>
              <FA icon={faPlus} />
            </button>
            <Menu label="Chat history" trigger={<FA icon={faClockRotateLeft} />} className="cx-more">
              <MenuLabel>Recent chats</MenuLabel>
              {chats.length === 0 && <MenuItem disabled>No chats yet</MenuItem>}
              {chats.slice(0, 12).map((c) => (
                <MenuItem key={c.id} onSelect={() => switchTo(c.id)}>
                  <span>
                    {c.pinned && <FA icon={faThumbtack} />} {prettyTitle(c.title)} · {ageShort(c.updated_at)}
                  </span>
                </MenuItem>
              ))}
            </Menu>
            {active && (
              <Menu label="More options" trigger={<FA icon={faEllipsis} />} className="cx-more">
                <MenuItem onSelect={rename}>
                  <span>
                    <FA icon={faPen} /> Rename
                  </span>
                </MenuItem>
                <MenuItem onSelect={() => patch({ pinned: !active.pinned })}>
                  <span>
                    <FA icon={faThumbtack} /> {active.pinned ? "Unpin" : "Pin"}
                  </span>
                </MenuItem>
                <MenuItem onSelect={duplicate}>
                  <span>
                    <FA icon={faClone} /> Duplicate
                  </span>
                </MenuItem>
                <MenuItem onSelect={() => setSharing(true)}>
                  <span>
                    <FA icon={faShareNodes} /> {active.share_token ? "Manage shared link" : "Share"}
                  </span>
                </MenuItem>
                <MenuItem onSelect={copyMarkdown}>
                  <span>
                    <FA icon={faCopy} /> Copy as Markdown
                  </span>
                </MenuItem>
                <MenuItem onSelect={exportMarkdown}>
                  <span>
                    <FA icon={faDownload} /> Export as Markdown
                  </span>
                </MenuItem>
                <MenuItem onSelect={() => window.location.assign(`/dashboard/chat?c=${active.id}`)}>
                  <span>
                    <FA icon={faArrowUpRightFromSquare} /> Open in full chat
                  </span>
                </MenuItem>
                <MenuSeparator />
                <MenuItem danger onSelect={clear}>
                  <span>
                    <FA icon={faEraser} /> Clear messages
                  </span>
                </MenuItem>
                <MenuItem danger onSelect={remove}>
                  <span>
                    <FA icon={faTrash} /> Delete chat
                  </span>
                </MenuItem>
              </Menu>
            )}
            <button type="button" className="icon-btn" aria-label="Close chat" onClick={() => setOpen(false)}>
              <FA icon={faXmark} />
            </button>
          </header>

          <ChatLayout
            footer={
              <>
                {err && (
                  <p className="form-err" role="alert">
                    {err}
                  </p>
                )}
                {noAi && (
                  <ChatSystemMessage icon={<FA icon={faTriangleExclamation} />}>No AI is selected, so replies aren’t generated.</ChatSystemMessage>
                )}
                {needsPlan && <AiPlanPrompt />}
                {typing !== null && <StopReply onStop={stop} />}
                <Composer
                  key={chatId ?? "new"}
                  draftKey={`widget:${chatId ?? "new"}`}
                  busy={busy}
                  providers={providers}
                  provider={provider}
                  onProvider={selectProvider}
                  onSend={send}
                  onError={setErr}
                  autoFocus
                />
              </>
            }
          >
            {copied && (
              <p className="self-center rounded-pill bg-surface px-3 py-1 text-xs text-fg-muted shadow-e1" role="status">
                Copied to clipboard
              </p>
            )}
            {list.length === 0 && typing === null && !sending ? (
              <div className="my-auto px-4 text-center">
                <p className="font-serif font-semibold text-[28px] leading-tight text-fg-strong">Hi, how can I help?</p>
                <p className="mt-1 text-sm text-fg-muted">
                  I can answer questions and turn what you tell me into journal entries, to-dos and notes.
                </p>
                <div className="mt-4 flex flex-col items-stretch gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="rounded-pill bg-surface px-4 py-2 text-left text-sm text-fg shadow-e1 transition hover:bg-surface-muted disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void send(s, [], () => {})}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ChatMessageList endRef={endRef}>
                {list.map((m) => {
                  const parsed = m.role === "assistant" ? parseChatActions(m.body) : null;
                  if (m.id === lastAnswer?.id && replacing) return null;
                  return (
                    <ChatMessage key={m.id} role={m.role}>
                      <ChatMessageBubble>
                        {parsed ? (
                          <>
                            {parsed.body && <Markdown text={parsed.body} />}
                            <Sources sources={parsed.sources} />
                            {chatId && <ChatToolCalls shows={parsed.shows} proposals={parsed.proposals} messageId={m.id} chatId={chatId} onAsk={m.id === lastAnswer?.id && !busy && !noAi ? (t) => void send(t, [], () => {}) : undefined} />}
                          </>
                        ) : editing === m.id && chatId ? (
                          <EditMessage initial={m.body} busy={busy} onCancel={() => setEditing(null)} onSend={(text) => void resend(chatId, m, text)} />
                        ) : (
                          m.body && m.body !== "Attachment" && <ChatTokenizedText text={m.body} />
                        )}
                        {m.attachments.map((a) => {
                          const u = urls[a.path];
                          return (
                            <div key={a.path} className="cx-att">
                              {u && a.type.startsWith("image/") && <AttachmentImage src={u} name={a.name} />}
                              {u && a.type.startsWith("audio/") && <AudioWave src={u} label={a.name} />}
                              {!a.type.startsWith("image/") &&
                                !a.type.startsWith("audio/") &&
                                (u ? (
                                  <a href={u} target="_blank" rel="noopener noreferrer">
                                    <FA icon={faPaperclip} /> {a.name}
                                  </a>
                                ) : (
                                  <span>{a.name}</span>
                                ))}
                            </div>
                          );
                        })}
                        <div className="cx-msgfoot">
                          {parsed && (parsed.body || m.body) && (
                            <ChatMessageActions text={parsed.body || m.body} onRedo={m.id === lastAnswer?.id && mayRedo && chatId ? () => void redo(chatId) : undefined} />
                          )}
                          {m.id === lastAsk?.id && mayRedo && editing !== m.id && m.body && (
                            <span className="cx-acts">
                              <button type="button" aria-label="Edit your message" title="Edit" onClick={() => setEditing(m.id)}>
                                <FA icon={faPen} />
                              </button>
                            </span>
                          )}
                          <ChatMessageMetadata at={m.created_at} />
                        </div>
                      </ChatMessageBubble>
                    </ChatMessage>
                  );
                })}
                {followUps && followUps.chatId === chatId && typing === null && <FollowUps items={followUps.items} disabled={busy} onPick={(t) => void send(t, [], () => {})} />}
                {outgoing && <OutgoingMessage message={sending} waiting={noAi || outgoing.asked ? null : REPLY_MODES[0].waiting} />}
                {typing !== null && (
                  <StreamingReply writing={typing} />
                )}
              </ChatMessageList>
            )}
          </ChatLayout>
        </section>
      )}

      <button
        ref={launcherRef}
        type="button"
        aria-label={open ? "Close chat" : "Open chat"}
        aria-expanded={open}
        className="grid size-10 place-items-center rounded-r2 bg-raised text-[15px] text-fg-muted shadow-[inset_0_0_0_1px_var(--line-2),var(--shadow-hair)] transition-colors duration-150 hover:bg-hover hover:text-fg max-[600px]:size-12"
        onClick={() => setOpen((o) => !o)}
      >
        <FA icon={open ? faXmark : faCommentDots} />
      </button>
    </div>
  );
}
