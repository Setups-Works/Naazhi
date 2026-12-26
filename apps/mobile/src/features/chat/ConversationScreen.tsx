import { BrandMark } from "@/components/ui/BrandMark";
import { useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { canRedo, isPreparing, parseChatActions, type ChatProposal, type ShowItem, type WebSource, type WebStep } from "@untitled/validation";

import { Composer } from "./Composer";
import { EditMessageSheet } from "./EditMessageSheet";
import { ChatFollowUps, ChatLayout, ChatMessage, ChatMessageBubble, ChatMessageList, ChatMessageMetadata, ChatReplyActions, ChatSystemMessage, ChatTokenizedText, ChatToolCalls, Sources, Thinking, WebSteps } from "./kit";
import { readReplyOptions, setReplyOptions } from "./replyOptions";
import { uploadChatFile, type PendingFile } from "./files";
import { useAiProviders } from "./providers";
import { useChatActions, useChats, useMessages } from "./queries";
import { streamReply } from "./streamReply";
import { SubChatLink } from "./kit/SubChatLink";
import type { Chat, Message } from "./types";
import { AiPlanPrompt } from "@/features/billing/AiPlanPrompt";
import { NO_PLAN_CODE, REPLY_MODES, type ReplyMode } from "@untitled/logic";
import { prettyTitle } from "./text";
import type { Attachment } from "@untitled/types";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { AttachmentGallery } from "@/components/ui/AttachmentGallery";
import { Markdown } from "@/components/ui/Markdown";
import { Icon } from "@/components/ui/Icon";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Palette, Radius, themedStyles } from "@/constants/theme";
import { useNoteActions } from "@/features/notes/queries";
import { errorMessage } from "@/lib/api";
import { greeting } from "@/lib/dates";
import { useAppState } from "@/providers/AppState";
import { useLayout } from "@/lib/layout";

const titleFrom = (text: string) => prettyTitle((text.split("\n")[0]?.trim() || "New chat").slice(0, 60));

/**
 * The conversation itself, shown right on the Chat tab. `chatId` is null for a new chat; the parent remounts this component
 * (via `key`) when another chat is picked, so each conversation starts with clean state and any streaming reply is aborted.
 */
export function Conversation({
  chatId: initialId,
  seed,
  onSeeded,
  onCreated,
  onOpen,
  embedded = false,
}: {
  /** Shown inside another screen (the setup), where no tab bar floats over the bottom. */
  embedded?: boolean;
  chatId: string | null;
  /** A first message to send by itself when this opens a new chat. */
  seed?: string;
  /** Called as the seed is sent, so the parent doesn't offer it to a later chat. */
  onSeeded?: () => void;
  onCreated: (id: string) => void;
  /** Opens another chat (the new one made with "Start a sub chat from here"). */
  onOpen?: (id: string) => void;
}) {
  const { user } = useAppState();
  const [chatId, setChatId] = useState<string | null>(initialId);
  const messagesQ = useMessages(chatId ?? undefined);
  const chatsQ = useChats();
  const { providers, provider, select: selectProvider, loading: providersLoading } = useAiProviders();
  const { createChat, addMessage, editMessage, duplicateChat, refreshChats, refreshMessages } = useChatActions();
  const [error, setError] = useState("");
  const [needsPlan, setNeedsPlan] = useState(false);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [looking, setLooking] = useState<{ steps: WebStep[]; mode: ReplyMode }>({ steps: [], mode: "quick" });
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [redoing, setRedoing] = useState(false);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const { create: createNote } = useNoteActions();
  const [busy, setBusy] = useState(false);
  /** The message being sent, shown before the server has it. */
  const [outgoing, setOutgoing] = useState<{ id: string; body: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // The floating tab bar covers the bottom of the screen when keyboard is not visible.
  // The floating navbar sits under the composer on a phone; the tablet sidebar does not.
  const { sidebar } = useLayout();
  const lift = !keyboard && !embedded && !sidebar ? insets.bottom + 78 : 8;

  // Leaving the screen stops any reply still streaming.
  useEffect(() => () => abort.current?.abort(), []);

  /** Asks for the answer and shows it as it is written. `redo` replaces the answer the last message already has. */
  async function answer(target: string, redo = false) {
    const controller = new AbortController();
    abort.current = controller;
    setFollowUps([]);
    setNeedsPlan(false);
    setRedoing(redo);
    setStreaming("");
    const options = readReplyOptions();
    if (options.mode === "deep") setReplyOptions({ mode: "quick" }); // research is for one message
    setLooking({ steps: [], mode: options.mode });
    try {
      const failure = await streamReply({ chatId: target, provider, redo, signal: controller.signal, options, onText: (text, steps) => { setStreaming(text); setLooking((l) => (l.steps.length === steps.length ? l : { ...l, steps })); }, onFollowUps: setFollowUps });
      if (failure?.code === NO_PLAN_CODE) setNeedsPlan(true);
      else if (failure) setError(failure.message);
    } catch {
      // A stopped answer is saved by the server a moment after the connection closes.
      if (controller.signal.aborted) await new Promise((r) => setTimeout(r, 1200));
      else setError("The AI couldn’t reply. Your message was saved.");
    } finally {
      await refreshMessages(target);
      // A new chat gets its name together with the first answer.
      void refreshChats();
      setStreaming(null);
      setRedoing(false);
      abort.current = null;
    }
  }

  async function redo(change?: { id: string; body: string }) {
    if (busy || !chatId) return;
    setBusy(true);
    setError("");
    try {
      if (change) {
        await editMessage.mutateAsync({ ...change, chatId });
        setEditing(null);
      }
      await answer(chatId, true);
    } catch (e) {
      setError(errorMessage(e, "Couldn’t change that message."));
    } finally {
      setBusy(false);
    }
  }

  async function branch(upTo: string) {
    const chat = chatsQ.data?.find((c) => c.id === chatId);
    if (busy || !chat) return;
    setBusy(true);
    setError("");
    try {
      onOpen?.((await duplicateChat.mutateAsync({ chat, upTo })).id);
    } catch (e) {
      setError(errorMessage(e, "Couldn’t start a sub chat from here."));
    } finally {
      setBusy(false);
    }
  }

  /** Keeps an answer as a note; its first line becomes the title. */
  async function saveNote(text: string): Promise<boolean> {
    const first = text.split("\n").find((l) => l.trim()) ?? "";
    try {
      await createNote.mutateAsync({ title: first.replace(/^[#>*\s-]+/, "").slice(0, 80), body: text });
      return true;
    } catch (e) {
      setError(errorMessage(e, "Couldn’t save that as a note."));
      return false;
    }
  }

  async function send(text: string, files: PendingFile[], saved: () => void): Promise<boolean> {
    if (busy || (!text && !files.length) || !user) return false;
    setBusy(true);
    setError("");
    setNeedsPlan(false);
    setFollowUps([]);
    setOutgoing({ id: "outgoing", body: text || files.map((f) => f.name).join(", ") });
    try {
      let target = chatId;
      if (!target) {
        const chat = await createChat.mutateAsync(titleFrom(text || files[0]?.name || "New chat"));
        if (!chat) throw new Error("Couldn’t start that chat.");
        target = chat.id;
        setChatId(target);
        onCreated(target); // lets the parent highlight this chat in the recents list without remounting
      }
      // Files go to storage first (a failed one is reported and skipped), then the message is saved with their descriptions.
      const attachments: Attachment[] = [];
      for (const f of files) {
        try {
          attachments.push(await uploadChatFile(user.id, target, f));
        } catch {
          setError(`Couldn’t upload ${f.name}.`);
        }
      }
      const sent = await addMessage.mutateAsync({ chatId: target, body: text || (attachments.length ? "Attachment" : ""), attachments });
      if (sent) setOutgoing((o) => o && { ...o, id: sent.id });
      saved(); // the message is stored: empty the box now, not after the AI answers
      if (provider === "none") return true; // "No AI": the message is saved, no reply is generated
      await answer(target);
      return true;
    } catch (e) {
      setError(errorMessage(e, "Couldn’t send that message."));
      return false;
    } finally {
      setOutgoing(null);
      setBusy(false);
    }
  }

  // Sent once, and only after the AI list has loaded, so the reply isn't skipped as "No AI".
  const seeded = useRef(false);
  useEffect(() => {
    if (!seed || initialId || seeded.current || providersLoading || !user) return;
    seeded.current = true;
    onSeeded?.();
    void send(seed, [], () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send changes every render; this must run once per mount
  }, [seed, initialId, providersLoading, user]);

  const all = messagesQ.data ?? [];
  const parentId = chatsQ.data?.find((c) => c.id === chatId)?.parent_id;
  const parentChat = parentId ? chatsQ.data?.find((c) => c.id === parentId) : undefined;
  const last = all[all.length - 1];
  const lastAnswer = last?.role === "assistant" ? last : undefined;
  const lastAsk = lastAnswer ? all[all.length - 2] : last;
  const mayRedo = !busy && provider !== "none" && lastAsk?.role === "user" && (!lastAnswer || canRedo(lastAnswer.body));
  // Not while the provider list is still loading: "No AI" is only the placeholder until the server answers.
  const noAi = provider === "none" && !providersLoading;
  // While a new try is being written, the answer it replaces steps aside (it comes back if that is stopped).
  const messages: Message[] = redoing && lastAnswer ? all.slice(0, -1) : outgoing && !all.some((m) => m.id === outgoing.id) ? [...all, { ...outgoing, role: "user", created_at: "", attachments: [] }] : all;
  const waiting = streaming === "" && !looking.steps.length ? REPLY_MODES.find((m) => m.id === looking.mode)!.waiting : streaming === null && outgoing && !noAi ? REPLY_MODES[0].waiting : "";

  return (
    <ChatLayout
      footer={
        <>
          {noAi ? <ChatSystemMessage>No AI is selected. Messages are saved to the chat without replies.</ChatSystemMessage> : null}
          {error ? <ChatSystemMessage kind="error">{error}</ChatSystemMessage> : null}

          {needsPlan ? <AiPlanPrompt /> : null}

          {streaming !== null ? (
            <View style={styles.stopRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Stop reply" onPress={() => abort.current?.abort()} style={styles.stop}>
                <Icon name="stop" size={12} color={Palette.clayFg} />
                <AppText variant="small" color={Palette.clayFg}>
                  Stop
                </AppText>
              </Pressable>
            </View>
          ) : null}

          <Composer
            busy={busy}
            providers={providers}
            provider={provider}
            onProvider={selectProvider}
            onSend={send}
            onError={setError}
            bottomInset={lift}
          />
        </>
      }
    >
      {chatId && messagesQ.isPending && !outgoing ? (
        <LoadingState />
      ) : messagesQ.isError ? (
        <ErrorState message={errorMessage(messagesQ.error)} onRetry={() => void messagesQ.refetch()} />
      ) : (
        <ChatMessageList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={parentChat && onOpen ? <SubChatLink chat={parentChat} back onOpen={onOpen} /> : undefined}
          ListEmptyComponent={
            streaming === null ? (
              <View style={styles.hello}>
                <BrandMark size={44} on="page" />
                <AppText variant="title" align="center">
                  {greeting()}
                  {user ? `, ${user.name.split(" ")[0]}` : ""}
                </AppText>
                <AppText variant="body" align="center" color={Palette.fgMuted}>
                  What’s on your mind?
                </AppText>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Bubble role={item.role} text={item.body} messageId={item.id} chatId={chatId} attachments={item.attachments} at={item.created_at}
              onSaveNote={saveNote}
              subChats={onOpen ? (chatsQ.data ?? []).filter((c) => c.parent_message_id === item.id) : undefined}
              onOpen={onOpen}
              onBranch={onOpen && !busy && item.role === "assistant" ? () => void branch(item.id) : undefined}
              onAsk={item.id === lastAnswer?.id && !busy && provider !== "none" ? (t) => void send(t, [], () => {}) : undefined}
              onRedo={item.id === lastAnswer?.id && mayRedo ? () => void redo() : undefined}
              onEdit={item.id === lastAsk?.id && mayRedo && item.body ? () => setEditing({ id: item.id, body: item.body }) : undefined}
            />
          )}
          ListFooterComponent={
            waiting ? (
              <ChatMessage role="assistant">
                <ChatMessageBubble mine={false} wide={false}>
                  <Thinking text={waiting} />
                </ChatMessageBubble>
              </ChatMessage>
            ) : streaming !== null ? <Bubble role="assistant" text={streaming} steps={looking.steps} started={streaming !== ""} writing /> : followUps.length ? <ChatFollowUps items={followUps} disabled={busy} onPick={(t) => void send(t, [], () => {})} /> : mayRedo && !lastAnswer ? (
              // The question is saved but has no answer: the AI was busy, or the app was closed too soon.
              <Button title="Try again" kind="secondary" onPress={() => void redo()} style={styles.again} />
            ) : undefined
          }
        />
      )}
      {editing ? <EditMessageSheet key={editing.id} initial={editing.body} busy={busy} onClose={() => setEditing(null)} onSend={(body) => void redo({ id: editing.id, body })} /> : null}
    </ChatLayout>
  );
}

function Bubble({
  role,
  text,
  messageId,
  chatId,
  attachments = [],
  at,
  onSaveNote,
  onRedo,
  onEdit,
  onBranch,
  onAsk,
  subChats = [],
  onOpen,
  writing = false,
  steps = [],
  started = true,
}: {
  role: "user" | "assistant";
  text: string;
  messageId?: string;
  chatId?: string | null;
  attachments?: Attachment[];
  at?: string;
  onSaveNote?: (text: string) => Promise<boolean>;
  onRedo?: () => void;
  onEdit?: () => void;
  onBranch?: () => void;
  onAsk?: (text: string) => void;
  subChats?: Chat[];
  onOpen?: (id: string) => void;
  /** Still being written: cards to show appear at once, drafts once the answer is saved. */
  writing?: boolean;
  /** What is being looked up on the web, and whether words of the answer have come. */
  steps?: WebStep[];
  started?: boolean;
}) {
  const preparing = writing ? isPreparing(text) : null;
  const mine = role === "user";
  // Only the assistant's own messages are parsed for drafts; text a user types can never create items.
  const { body, proposals, shows, sources } = mine ? { body: text, proposals: [] as ChatProposal[], shows: [] as ShowItem[], sources: [] as WebSource[] } : parseChatActions(text);
  return (
    <ChatMessage role={role}>
      <ChatMessageBubble mine={mine} wide={proposals.length > 0 || shows.length > 0 || sources.length > 0 || steps.length > 0}>
        <WebSteps steps={steps} writing={started} />
        {body && !(attachments.length && body === "Attachment") ? mine ? <ChatTokenizedText text={body} /> : <Markdown text={body} /> : null}
        {attachments.length ? <AttachmentGallery attachments={attachments} /> : null}
        <Sources sources={sources} />
        <ChatToolCalls shows={shows} proposals={proposals} messageId={messageId} chatId={chatId} onAsk={onAsk} />
        {preparing ? (
          <Thinking text={preparing === "draft" ? "Preparing a draft for you…" : "Getting that for you…"} />
        ) : null}
        {at && (mine ? onEdit : body) ? <ChatReplyActions text={mine ? undefined : body} onSaveNote={onSaveNote} onRedo={onRedo} onEdit={onEdit} onBranch={onBranch} /> : null}
        {at ? <ChatMessageMetadata at={at} mine={mine} /> : null}
        {onOpen ? subChats.map((c) => <SubChatLink key={c.id} chat={c} onOpen={onOpen} />) : null}
      </ChatMessageBubble>
    </ChatMessage>
  );
}

const styles = themedStyles(() => ({
  again: { alignSelf: "flex-start" },
  stopRow: { alignItems: "center", paddingBottom: 4 },
  stop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    backgroundColor: Palette.clayBg,
  },
  messages: { padding: 20, gap: 10, flexGrow: 1 },
  hello: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 80 },
}));
