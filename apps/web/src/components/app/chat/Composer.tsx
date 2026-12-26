"use client";
import { useRef, useState } from "react";
import { Icon as FA } from "@/components/ui/Icon";
import { faPaperclip } from "@fortawesome/free-solid-svg-icons";
import type { Provider } from "../../../lib/ai";
import ModelPicker from "./ModelPicker";
import ConnectorsMenu from "./ConnectorsMenu";
import ReplyOptionsMenu from "./ReplyOptionsMenu";
import FilePreviewList from "../../ui/FilePreviewList";
import {
  ChatComposer,
  ChatComposerDrawer,
  ChatComposerInput,
  ChatComposerToolbar,
  ChatComposerTokenElement,
  ChatDictationButton,
  ChatSendButton,
} from "./kit";
import { useRecorder } from "../useRecorder";
import { useDraftFiles, useDraftText } from "../../../hooks/useDraft";
import { clearDraft } from "../../../lib/drafts";
import { useSkills } from "../../../features/settings/useSkills";
import { useZohoStatus } from "../../../features/integrations/zoho";
import { useComposioStatus } from "../../../features/integrations/composio";
import { ALL_MENTIONS, googleConnectors, matchConnectors, mentionAt, zohoConnectors } from "../../../lib/connectors";

const MAX_BYTES = 10 * 1024 * 1024;

export default function Composer({
  busy,
  providers,
  provider,
  onProvider,
  onSend,
  onError,
  autoFocus,
  draftKey,
  starter = false,
}: {
  busy: boolean;
  /** Every AI choice (the server decides which are available). */
  providers: Provider[];
  /** Id of the selected provider. */
  provider: string;
  onProvider: (id: string) => void;
  /** Send the message. Call `saved()` as soon as it is stored so the input can be emptied; resolve false if sending failed. */
  onSend: (text: string, files: File[], saved: () => void) => Promise<boolean>;
  onError: (m: string) => void;
  autoFocus?: boolean;
  /** Where the unsent message, attachments and voice recordings are kept so a refresh doesn't lose them (one per chat). */
  draftKey: string;
  /** The text was put there by a starter chip, so it is not announced as a restored draft. */
  starter?: boolean;
}) {
  const [text, setText, restored] = useDraftText(draftKey);
  const [files, setFiles] = useDraftFiles(draftKey);
  // Typing "/" at the start lists the person's saved prompts (Settings → Skills); picking one puts its prompt in the box.
  const { skills } = useSkills();
  const slash = /^\/([a-z0-9-]*)$/i.exec(text);
  const skillMatches = slash ? skills.filter((s) => s.name.startsWith(slash[1].toLowerCase())) : [];
  // Typing "@" lists the apps the person connected (each with its logo); picking one puts "@Zoho Books" in the message, and the
  // assistant uses that app for the request. A small chip shows the app; the name is not repeated in the box.
  const zoho = useZohoStatus();
  const google = useComposioStatus();
  const connectors = [
    ...googleConnectors((google.data?.apps ?? []).filter((a) => a.state === "connected").map((a) => a.app)),
    ...zohoConnectors(zoho.data?.connected ? zoho.data.services : []),
  ];
  const mention = mentionAt(text);
  const [active, setActive] = useState(0);
  const [closedFor, setClosedFor] = useState("");
  const atMatches = mention && closedFor !== text ? matchConnectors(connectors, mention.query) : [];
  const showAt = !!mention && closedFor !== text && (connectors.length > 0 || (zoho.isFetched && google.isFetched));
  // A picked app becomes a small chip and the "@word" typed to find it is taken out of the box, so the name is shown once. It is put
  // back in front of the message when sending, which is how the assistant knows which app to use.
  const [picked, setPicked] = useState<string[]>([]);
  const pickConnector = (label: string) => {
    if (!mention) return;
    setText(text.slice(0, mention.start));
    setPicked((p) => (p.includes(label) ? p : [...p, label]));
    setActive(0);
    ta.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showAt || atMatches.length === 0) return e.key === "Escape" && showAt ? (setClosedFor(text), true) : false;
    if (e.key === "ArrowDown") return setActive((i) => (i + 1) % atMatches.length), true;
    if (e.key === "ArrowUp") return setActive((i) => (i - 1 + atMatches.length) % atMatches.length), true;
    if (e.key === "Enter" || e.key === "Tab") return pickConnector(atMatches[Math.min(active, atMatches.length - 1)].label), true;
    if (e.key === "Escape") return setClosedFor(text), true;
    return false;
  };
  const ta = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const current = providers.find((p) => p.id === provider) ?? providers[0];

  const rec = useRecorder((blob, type, secs) => {
    setFiles((f) => [...f, new File([blob], `voice-note-${secs}s.${type.includes("mp4") ? "m4a" : "webm"}`, { type })]);
  }, onError);

  const addFiles = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    const ok = picked.filter((f) => f.size <= MAX_BYTES);
    if (ok.length < picked.length) onError("Files can be up to 10 MB.");
    setFiles((f) => [...f, ...ok]);
  };

  // The message stands in the chat as soon as it is sent, so the box looks empty at once; the words stay here until the server has them.
  const [sending, setSending] = useState(false);
  const canSend = (text.trim() || files.length) && !busy;
  const withMentions = (t: string) => [...picked.map((l) => `@${l}`), t.trim()].filter(Boolean).join(" ");
  /**
   * Called by the chat as soon as the message is saved. The input is emptied then (not after the AI has answered), and the
   * saved draft is erased explicitly: sending the first message of a new chat swaps this input for a new one, so a draft
   * left behind would reappear in the next new chat.
   */
  function sent() {
    setSending(false);
    void clearDraft(draftKey);
    setText("");
    setFiles([]);
    setPicked([]);
    if (ta.current) ta.current.style.height = "";
  }

  async function submit() {
    if (!canSend) return;
    setSending(true);
    const done = await onSend(withMentions(text), files, sent);
    setSending(false);
    if (done) sent();
  }

  return (
    <ChatComposer onSubmit={submit}>
      <ChatComposerDrawer>
        <FilePreviewList files={sending ? [] : files} onRemove={(i) => setFiles((x) => x.filter((_, j) => j !== i))} />
        {slash && (
          <ul className="cx-slash" aria-label="Skills">
            {skillMatches.length === 0 ? (
              <li className="cx-slash-none">{skills.length === 0 ? "No skills yet. Add one in Settings → Skills." : "No skill with that name."}</li>
            ) : (
              skillMatches.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setText(s.prompt);
                      ta.current?.focus();
                    }}
                  >
                    <b className="font-mono">/{s.name}</b>
                    <small>{s.description || s.prompt.slice(0, 70)}</small>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
        {showAt && (
          <ul className="cx-slash" aria-label="Connected apps" role="listbox">
            {atMatches.length === 0 ? (
              <li className="cx-slash-none">{connectors.length === 0 ? "No apps connected yet. Connect one with the plug button below." : "No connected app with that name."}</li>
            ) : (
              atMatches.map((c, i) => (
                <li key={c.id} role="option" aria-selected={i === Math.min(active, atMatches.length - 1)}>
                  <button type="button" data-active={i === Math.min(active, atMatches.length - 1)} className="data-[active=true]:bg-hover" onClick={() => pickConnector(c.label)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.logo} alt="" width={18} height={18} className="shrink-0 self-center object-contain" />
                    <b>@{c.label}</b>
                    <small>Use in this message</small>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
        {picked.length > 0 && !sending && (
          <p className="m-0 flex flex-wrap items-center gap-1.5" aria-label="Apps used in this message">
            {picked.map((label) => (
              <ChatComposerTokenElement key={label} onRemove={() => setPicked((p) => p.filter((x) => x !== label))} removeLabel={`Remove ${label}`}>
                <span className="inline-flex items-center gap-1.5 text-[12.5px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ALL_MENTIONS.find((c) => c.label === label)?.logo ?? ""} alt="" width={13} height={13} className="object-contain" />@{label}
                </span>
              </ChatComposerTokenElement>
            ))}
          </p>
        )}
        {restored && !starter && !sending && (
          <p className="m-0 flex items-center gap-2 text-[12.5px] text-fg-subtle" role="status">
            <ChatComposerTokenElement onRemove={sent} removeLabel="Discard the restored draft">
              Restored your unsent draft
            </ChatComposerTokenElement>
          </p>
        )}
      </ChatComposerDrawer>
      <ChatComposerInput ref={ta} value={sending ? "" : text} onChange={(t) => !sending && setText(t)} onSubmit={submit} autoFocus={autoFocus} onKey={onKey} />
      <ChatComposerToolbar>
        <button type="button" className="ne-btn" aria-label="Attach files" onClick={() => picker.current?.click()}>
          <FA icon={faPaperclip} />
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <ConnectorsMenu picked={picked} onToggle={(label) => setPicked((p) => (p.includes(label) ? p.filter((x) => x !== label) : [...p, label]))} />
        <ReplyOptionsMenu provider={current} />
        <ModelPicker providers={providers} current={current} onSelect={onProvider} />
        <span className="cx-spacer" />
        <ChatDictationButton recording={rec.recording} secs={rec.secs} onToggle={rec.toggle} />
        <ChatSendButton disabled={!canSend} />
      </ChatComposerToolbar>
    </ChatComposer>
  );
}
