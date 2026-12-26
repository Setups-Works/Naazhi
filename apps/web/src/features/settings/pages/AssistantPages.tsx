"use client";
import Link from "next/link";
import { useState } from "react";
import type { Prefs } from "../../../lib/prefs";
import { useConfirm } from "../../../components/ui/Confirm";
import { useAiCatalog, useAiConnectionActions } from "../../ai/connections";
import { ProviderLogo } from "../../../components/ui/ProviderLogo";
import ConnectAiDialog from "../../../components/app/chat/ConnectAiDialog";
import { usePrefsSave } from "../usePrefsSave";
import { Icon as FA } from "@/components/ui/Icon";
import { faArrowRight, faArrowUpRightFromSquare, faClock, faEnvelope, faPlus } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { AppRow, SettingsEmpty, SettingsNotice, SettingsRow, SettingsSection } from "../ui";

const SOON = "Not available yet";
const later = (what: string) => `${what} isn’t available yet. This page shows what you’ll be able to do.`;

/**
 * API keys: connect your own AI. ChatGPT (sign in once, uses your ChatGPT plan) and keys for OpenAI, Anthropic, Google and OpenRouter.
 * Keys are checked with the provider, stored encrypted and only used to answer your own messages; the models then appear in the chat's
 * model picker. Same data as the picker's "Connect an AI" dialog (features/ai/connections).
 */
export function ApiKeysPage() {
  const [err, setErr] = useState("");
  const catalog = useAiCatalog();
  const { saveKey, disconnect } = useAiConnectionActions(setErr);
  const { ask, dialog } = useConfirm();
  const [adding, setAdding] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [connect, setConnect] = useState(false);
  const groups = catalog.data?.groups ?? [];
  const chatgpt = groups.find((g) => g.kind === "chatgpt");
  const keys = groups.filter((g) => g.kind === "key");
  const mine = groups.filter((g) => g.connected);
  const tile = (id: string) => (
    <span className="grid size-11 shrink-0 place-items-center rounded-r2 border bg-raised">
      <ProviderLogo id={id} size={22} />
    </span>
  );

  return (
    <>
      {dialog}
      {connect && <ConnectAiDialog start="chatgpt" onClose={() => setConnect(false)} />}
      {err && (
        <p className="form-err mt-3" role="alert">
          {err}
        </p>
      )}
      <SettingsSection title="Your keys">
        {mine.length ? (
          mine.map((g) => (
            <AppRow
              key={g.id}
              name={g.kind === "chatgpt" ? "ChatGPT subscription" : g.label}
              description={g.kind === "chatgpt" ? "Connected. Naazhi uses your ChatGPT plan for chat." : `Key saved, ending ${g.hint ?? "••••"}`}
              logo={tile(g.id)}
            >
              <Button
                variant="outline"
                disabled={disconnect.isPending}
                onClick={async () => {
                  const what = g.kind === "chatgpt" ? "ChatGPT connection" : `${g.label} key`;
                  if (await ask({ title: `Remove your ${what}?`, body: `Naazhi stops using it. What we stored is deleted.`, confirmLabel: "Remove", danger: true })) disconnect.mutate(g.id);
                }}
              >
                Remove
              </Button>
            </AppRow>
          ))
        ) : (
          <SettingsEmpty>No keys yet. Naazhi uses your plan’s credit for everything. Add a key below to use your own.</SettingsEmpty>
        )}
      </SettingsSection>

      <h2 className="m-0 mt-8 mb-2 flex items-baseline gap-2 text-[15px] font-semibold">
        Available providers <small className="text-[13px] font-normal text-ink-3">{keys.length + 1} providers</small>
      </h2>
      <h3 className="m-0 mb-2 text-[13.5px] font-medium">
        Chat &amp; writing <span className="font-normal text-ink-3">· Models Naazhi can run on your own key</span>
      </h3>
      <div className="divide-y divide-line overflow-hidden rounded-r3 border bg-raised">
        {chatgpt && (
          <AppRow
            name="ChatGPT"
            description="Naazhi uses your ChatGPT subscription for chat instead of your plan’s credit."
            logo={tile("chatgpt")}
          >
            <Button disabled={!chatgpt.configured} title={chatgpt.configured ? undefined : "Not set up on this server yet"} onClick={() => setConnect(true)}>
              {chatgpt.connected ? "Manage ChatGPT" : "Connect ChatGPT"}
            </Button>
          </AppRow>
        )}
        {keys.map((g) => (
          <div key={g.id}>
            <AppRow
              name={g.label}
              description={g.models.slice(0, 4).map((m) => m.label).join(", ")}
              extra={<p className="m-0 mt-0.5 text-[13.5px] text-ink-3">Naazhi uses it for chat, writing and other model calls</p>}
              logo={tile(g.id)}
            >
              {g.keyUrl && (
                <a href={g.keyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-2 text-[14px] text-ink-2 hover:text-ink">
                  Get a key <FA icon={faArrowUpRightFromSquare} className="text-[11px]" />
                </a>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setAdding(adding === g.id ? null : g.id);
                  setApiKey("");
                  setErr("");
                }}
              >
                {g.connected ? "Replace key" : "Add key"}
              </Button>
            </AppRow>
            {adding === g.id && (
              <form
                className="grid gap-3 bg-side px-4 py-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  setErr("");
                  saveKey.mutate({ provider: g.id, apiKey: apiKey.trim() }, { onSuccess: () => { setAdding(null); setApiKey(""); } });
                }}
              >
                <label className="grid gap-1 text-[13.5px] text-ink-2">
                  {g.label} API key
                  <Input type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste your key" maxLength={400} />
                </label>
                <p className="m-0 text-[12.5px] text-ink-3">We check it with {g.label}, then store it encrypted. It is only used to answer your own messages and is never shown again.</p>
                <div className="flex gap-2">
                  <Button type="submit" disabled={apiKey.trim().length < 8 || saveKey.isPending}>
                    {saveKey.isPending ? "Checking…" : "Save key"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setAdding(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </div>
        ))}
      </div>
      <p className="m-0 mt-3 px-1 text-[13.5px] text-ink-3">Your key is stored encrypted and only the last few characters are shown.</p>
    </>
  );
}

const MAIL_SERVICES = ["Gmail", "Outlook", "Zoho Mail"];

/** Excluded labels: mail labels Naazhi never reads, saved with your preferences. */
export function LabelsPage({ prefs: initial }: { prefs: Prefs }) {
  const { prefs, change, error } = usePrefsSave(initial);
  const [name, setName] = useState("");
  const [account, setAccount] = useState(MAIL_SERVICES[0]);
  const list = prefs.excludedLabels;
  const clean = name.trim().slice(0, 80);
  const dupe = list.some((l) => l.account === account && l.name.toLowerCase() === clean.toLowerCase());
  const canAdd = clean.length > 0 && !dupe && list.length < 100;
  return (
    <>
      <SettingsSection title="Labels">
        {list.length === 0 ? (
          <SettingsEmpty>No labels excluded. Naazhi reads every label in your connected email.</SettingsEmpty>
        ) : (
          list.map((l) => (
            <SettingsRow key={`${l.account}:${l.name}`} title={l.name} description={l.account}>
              <Button variant="ghost" onClick={() => change({ excludedLabels: list.filter((x) => x !== l) })}>
                Remove
              </Button>
            </SettingsRow>
          ))
        )}
        <form
          className="bg-side p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canAdd) return;
            void change({ excludedLabels: [...list, { name: clean, account }] });
            setName("");
          }}
        >
          <div className="flex items-center gap-3 max-[600px]:flex-wrap">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Label name, like SPAM or Receipts" aria-label="Label name" className="h-10 min-w-0 flex-1" />
            <select value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Applies to" className="h-10 rounded-ctl border bg-raised px-3 text-[14px]">
              {MAIL_SERVICES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <Button type="submit" disabled={!canAdd}>
              <FA icon={faPlus} /> Exclude
            </Button>
          </div>
          <p className="m-0 mt-3 text-[13.5px] text-ink-3">{dupe ? "That label is already excluded." : "Common labels: INBOX, SENT, DRAFT, SPAM, TRASH, UNREAD, Promotions"}</p>
        </form>
      </SettingsSection>
      {error && (
        <p className="form-err" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

const UNDO = [5, 10, 15, 20, 30, 45, 60];

/** Email: undo send, reply alerts and one signature, saved with your preferences and used by email once it is connected. */
export function EmailPage({ prefs: initial }: { prefs: Prefs }) {
  const { prefs, change, error } = usePrefsSave(initial);
  const [sig, setSig] = useState(prefs.emailSignature);
  const [custom, setCustom] = useState(String(prefs.undoSendSecs));
  const secs = prefs.undoSendSecs;
  return (
    <>
      <SettingsSection title="Undo send">
        <div className="px-4 py-4">
          <b className="block text-[15px] font-semibold">Time to take it back</b>
          <div className="mt-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Undo send time">
            {UNDO.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={secs === n}
                className="h-8 rounded-pill px-3 text-[13px] text-ink-2 hover:bg-hover aria-checked:bg-ink aria-checked:text-paper"
                onClick={() => {
                  setCustom(String(n));
                  void change({ undoSendSecs: n });
                }}
              >
                {n}s
              </button>
            ))}
            <span className="text-[13px] text-ink-3">or</span>
            <Input
              inputMode="numeric"
              value={custom}
              aria-label="Seconds"
              className="h-8 w-16 text-center"
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 2))}
              onBlur={() => {
                const n = Math.min(60, Math.max(2, Number(custom) || 15));
                setCustom(String(n));
                if (n !== secs) void change({ undoSendSecs: n });
              }}
            />
            <span className="text-[13px] text-ink-3">seconds (2–60)</span>
          </div>
          <div className="mt-4 inline-flex items-center gap-3 rounded-pill bg-ink px-4 py-2 text-[13.5px] text-paper" aria-hidden>
            Email sent <span className="text-paper/70">· Undo {secs}s</span>
          </div>
        </div>
      </SettingsSection>
      <SettingsSection title="Replies">
        <SettingsRow title="Reply alerts" description="A chat message if someone replies or it bounces.">
          <Switch checked={prefs.replyAlerts} onCheckedChange={(v) => change({ replyAlerts: v })} aria-label="Reply alerts" />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Signature" note="One signature for every account">
        <div className="p-4">
          <Textarea value={sig} onChange={(e) => setSig(e.target.value.slice(0, 2000))} rows={5} placeholder="Your signature" aria-label="Signature" />
          <Button className="mt-3" disabled={sig === prefs.emailSignature} onClick={() => change({ emailSignature: sig })}>
            Save signature
          </Button>
        </div>
      </SettingsSection>
      {error && (
        <p className="form-err" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
