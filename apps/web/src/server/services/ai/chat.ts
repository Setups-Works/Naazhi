import "server-only";
import { estimateTokens, NO_PLAN_CODE } from "@untitled/logic/billing";
import { SUB_CHAT_MARK } from "@untitled/logic";
import { AiProviderError, parseChoice, type AiChunk, type AiMessage, type AiRequest, type AiUsage } from "../../providers/ai";
import { readPhotos } from "./photos";
import { WebTrail, withSources } from "./webSearch";
import { nvidiaProvider } from "../../providers/ai/nvidia";
import { customProvider } from "../../providers/ai/custom";
import { chatgptProvider } from "../../providers/ai/chatgpt";
import { parseChatgptChoice, parseOwnChoice } from "@untitled/logic/aiConnections";
import { chatgptCredentials, keyCredentials } from "./connections.service";
import { ServiceError } from "../../errors";
import { aiAccessFor, NO_PLAN } from "../billing/billing.service";
import { redis } from "../../redis";
import { userDb } from "../../db/builders";
import { calendarFor, isoDate, onWeekday } from "../../../lib/dates";
import { healthContextFor } from "../health/health.service";
import { zohoStatus } from "../integrations/zoho";
import { canRedo, isEmailDraft, takeFollowUps } from "@untitled/validation";
import { WIDGET_CHAT_LINE } from "./prompts/widgets";
import { cardsLine, CHAT_PROMPT, DEEP_LINE, FOLLOW_UPS_LINE, FOLLOW_UPS_REMINDER, organiseLine, personaLine, SUB_TITLE_LINE, TITLE_LINE, webLine, youDoLine, zohoLine } from "./prompts/chat";
import { emailOnlyOnCard, tidyEmailBody } from "./emails";
import { redraft } from "./unsaved";
import { asHistory, earlierLine, FILES_LINE, filesFor, savedLine, type HistoryRow } from "./context";
import { composioStatus } from "../composio";
import { composioLine } from "./prompts/composio";
import { SUSPICIOUS_PROMPT_GUARD, validateStoredUserPrompt } from "./promptValidation";
import { retrieveConversationMemories } from "../../repositories/conversation-memory.repository";
import { isMemoryActive } from "../memory/memory-preferences.service";
import { formatUntrustedMemoryContext, MEMORY_CONFIG } from "../memory/memory-config";
import { scheduleMemoryTurnIndexing } from "../memory/memory-indexing.service";

/** Limits live here (not in routes) so every caller gets the same behaviour. */
const LIMITS = { historyMessages: 20, olderMessages: 180, newChatMs: 120_000, charsPerMessage: 6000, repliesPerMinute: 20, savedChars: 19000, longMessage: 600 } as const;

/** The field of each draft kind that holds its text, where {{reply}} and {{previous}} may stand in for it. */
const TEXT_FIELD: Record<string, string> = { note: "body", zoho_mail: "body", zoho_cliq: "text", gmail_send: "body", email_draft: "body" };

/**
 * Whether a draft's weekday may decide its date. Models also invent one ("5 January" came back as a Thursday), so it only counts when the
 * person wrote that weekday, and never against a day of the month they wrote. In languages other than English the model's date stands.
 */
function saidWeekday(message: string, weekday: string, date: string | null): boolean {
  // "sat" and "sun" are ordinary words, so those two need the full name.
  const names: Record<string, string> = { mon: "mon(days?)?", tue: "tue(s|sdays?)?", wed: "wed(nesdays?)?", thu: "thu(rs?|rsdays?)?", fri: "fri(days?)?", sat: "saturdays?", sun: "sundays?" };
  const name = names[weekday.trim().slice(0, 3).toLowerCase()];
  if (!name || !new RegExp(`\\b${name}\\b`, "i").test(message)) return false;
  const day = date ? Number(date.slice(8, 10)) : 0;
  return !day || !new RegExp(`(?<![\\d:.])0?${day}(st|nd|rd|th)?(?![\\d:%]|\\s*[ap]\\.?m)\\b`, "i").test(message);
}

const DRAFT_BLOCK = /<create-item>([\s\S]*?)<\/create-item>/g;

/**
 * Tidies the draft blocks of a finished reply, in a way that doesn't depend on the language or topic of the conversation:
 * - a block whose JSON is broken (code pasted into a JSON string almost always breaks it) is dropped, so it can't surface as an empty draft;
 * - a note, email or chat-message draft whose text is the placeholder `{{reply}}` or `{{previous}}` gets the reply text itself, so whatever the assistant wrote (code, a plan,
 *   a recipe) is saved exactly as shown, without being squeezed through JSON;
 * - a journal draft whose text is `{{message}}` gets the person's own message, so a long story is kept word for word instead of being
 *   retyped by the model (which would cut it short);
 * - a to-do with a "weekday" that the person wrote gets the date worked out here: models name the right weekday but often write the date of another one.
 */
export function settleBlocks(written: string, previous: string, message = "", today = isoDate()): string {
  // Only the app marks a draft as saved. A model that copies such a block must not make an unsaved draft look saved.
  const full = asHistory(written);
  const plain = (s: string) =>
    s
      .replace(DRAFT_BLOCK, "")
      .replace(/<show-item>[\s\S]*?<\/show-item>/g, "") // cards to show are not part of a saved note
      .replace(/<(create|show)-item>[\s\S]*$/, "") // a block that was never closed (the answer ran out of room)
      .replace(/<created-item>[\s\S]*?<\/created-item>/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, 9_000);
  const now = plain(full);
  const before = plain(previous);
  // A one-line confirmation ("I've prepared a note for you") is not content. When that is all this reply says and the answer
  // before it was much longer, the earlier answer is what the note should hold, whichever placeholder the model picked.
  const confirmationOnly = now.length <= 240 && now.split("\n").filter(Boolean).length <= 2 && before.length > now.length * 2;
  const body: Record<string, string> = {
    "{{reply}}": confirmationOnly ? before : now,
    "{{previous}}": before || now,
  };
  // A note block with broken JSON (typically the model copied code into the body) still tells us what it wanted: a note with this
  // title. Its content is the reply or the earlier answer, exactly as for the placeholders, so the draft isn't lost.
  const rescue = (raw: string) => {
    if (!/"kind"\s*:\s*"note"/.test(raw)) return "";
    let title = "Note";
    const t = /"title"\s*:\s*"((?:[^"\\]|\\.){1,200})"/.exec(raw);
    if (t) {
      try {
        title = JSON.parse(`"${t[1]}"`) as string;
      } catch {
        /* keep the default title */
      }
    }
    const text = confirmationOnly || !now ? before : now;
    return text ? `<create-item>${JSON.stringify({ kind: "note", title, body: text })}</create-item>` : "";
  };
  const tidy = full.replace(DRAFT_BLOCK, (all, json: string) => {
    let a: { kind?: string } & Record<string, unknown>;
    let stray = false;
    try {
      a = JSON.parse(json) as typeof a;
    } catch {
      try {
        a = JSON.parse(json.slice(json.indexOf("{"), json.lastIndexOf("}") + 1)) as typeof a; // a stray quote or comma around a good draft
        stray = true;
      } catch {
        return rescue(json);
      }
    }
    const again = redraft(a, previous);
    if (again) return `<create-item>${JSON.stringify(again)}</create-item>`;
    let dated = false;
    for (const item of (a.kind === "task" ? [a] : a.kind === "tasks" && Array.isArray(a.items) ? a.items : []) as (Record<string, unknown> | null)[]) {
      if (typeof item?.weekday !== "string") continue;
      const given = typeof item.due_date === "string" ? item.due_date : null;
      const day = saidWeekday(message, item.weekday, given) ? onWeekday(item.weekday, given, today) : undefined;
      if (day) item.due_date = day;
      delete item.weekday;
      dated = true;
    }
    if (dated) return `<create-item>${JSON.stringify(a)}</create-item>`;
    // The placeholders stand for text, wherever the draft keeps its text: a note's body, an email's body, a chat message's text.
    // Without this an email draft showed a literal {{previous}} as its body.
    const field = a.kind ? TEXT_FIELD[a.kind] : undefined;
    const raw = field ? a[field] : undefined;
    if (a.kind === "journal" && typeof a.body === "string" && a.body.trim() === "{{message}}")
      return message.trim() ? `<create-item>${JSON.stringify({ ...a, body: message.trim().slice(0, 10_000) })}</create-item>` : "";
    const text = field && typeof raw === "string" ? body[raw.trim()] : undefined;
    if (a.kind && isEmailDraft(a.kind) && typeof (text ?? raw) === "string")
      return `<create-item>${JSON.stringify({ ...a, body: tidyEmailBody((text ?? raw) as string, typeof a.subject === "string" ? a.subject : "") })}</create-item>`;
    return text && field ? `<create-item>${JSON.stringify({ ...a, [field]: text })}</create-item>` : stray ? `<create-item>${JSON.stringify(a)}</create-item>` : all;
  });
  const open = tidy.lastIndexOf("<create-item>");
  return open < 0 || tidy.includes("</create-item>", open)
    ? emailOnlyOnCard(tidy)
    : `${tidy.slice(0, open).trimEnd()}\n${rescue(tidy.slice(open))}`.trimEnd();
}

/** Widgets are explained to the model only when the chat is about them: the list of what one can show is long. */
const WIDGET_WORD = /\b(wid?gd?[ei]ts?|widets?|home ?screen)\b/i;

export type ChatMode = "quick" | "think" | "deep";
const EFFORT = { quick: "low", think: "medium", deep: "high" } as const;

export type ChatReply = { ok: true; stream: ReadableStream<Uint8Array> } | { ok: false; status: number; error: string; code?: string };

const addUsage = (a: AiUsage, b?: AiUsage): AiUsage => ({ inputTokens: a.inputTokens + (b?.inputTokens ?? 0), outputTokens: a.outputTokens + (b?.outputTokens ?? 0) });

/** Allows `repliesPerMinute` replies per user per minute. Without Redis there is no limit (the provider's own limits still apply). */
export async function underRateLimit(userId: string) {
  const r = redis();
  if (!r) return true;
  try {
    const key = `ai:${userId}:${Math.floor(Date.now() / 60000)}`;
    const n = await r.incr(key);
    if (n === 1) await r.expire(key, 90);
    return n <= LIMITS.repliesPerMinute;
  } catch {
    return true; // a Redis hiccup must not block people from chatting
  }
}

/**
 * Generates the assistant's reply to the latest user message in a chat and returns it as a text stream.
 * The conversation is read as the signed-in user (row-level security decides which chats they may use), the finished
 * reply is saved as an assistant message, and the provider key never leaves the server. Prompt and answer text are never logged.
 */
export async function startChatReply(opts: {
  userId: string;
  chatId: string;
  providerId: string;
  localDate: string;
  /** Whether the caller can draw a list draft (many to-dos on one card). */
  lists?: boolean;
  /** Answer the latest message again, in place of the answer it has. */
  redo?: boolean;
  /** Whether the caller can show suggested next messages. */
  followUps?: boolean;
  /** Which cards the caller can draw (see CHAT_CARDS). Absent for older phone apps. */
  cards?: number;
  /** The person left web search on. Only used when the chosen AI can search and the caller can show the sources. */
  web?: boolean;
  /** How much work goes into the answer: a quick one, one that is thought through, or a researched report. */
  mode?: ChatMode;
  signal?: AbortSignal;
}): Promise<ChatReply> {
  if (!(await underRateLimit(opts.userId)))
    return { ok: false, status: 429, error: "You’re sending messages very fast. Wait a moment and try again." };

  const db = userDb(opts.userId);
  const { data } = await db
    .from("chat_messages")
    .select("id,role,body,attachments")
    .eq("chat_id", opts.chatId)
    .order("created_at", { ascending: false })
    .limit(LIMITS.historyMessages + LIMITS.olderMessages);
  const all = ((data ?? []) as HistoryRow[]).reverse();
  // The answer being replaced is left out of what the model reads, and deleted only once the new one is saved.
  const old = opts.redo && all.length > 1 && all[all.length - 1].role === "assistant" ? all.pop()! : null;
  // The latest messages are read whole; of a longer chat, the parts before them that matter now are carried along (context.ts).
  const rows = all.slice(-LIMITS.historyMessages);
  const older = all.slice(0, -LIMITS.historyMessages);
  if (old && !canRedo(old.body)) return { ok: false, status: 409, error: "This answer already saved something for you, so it can’t be written again. Send a new message instead." };
  if (!rows.length) return { ok: false, status: 404, error: "Chat not found." };
  if (rows[rows.length - 1].role !== "user") return { ok: false, status: 400, error: "Nothing to reply to." };
  const latestPrompt = validateStoredUserPrompt(rows[rows.length - 1].body);
  if (!latestPrompt.ok) {
    const error =
      latestPrompt.reason === "empty"
        ? "Write a message before sending it."
        : latestPrompt.reason === "too_long"
          ? "That message is too long. Shorten it and try again."
          : "That message contains unsupported input.";
    return { ok: false, status: 400, error };
  }

  // A model the person connected themselves (their own key, or their ChatGPT sign-in) is paid by them directly: it doesn't go through
  // the plan's allowance or metering. Everything else follows the plan: their own key plan, or ours counted against an allowance.
  const own = parseOwnChoice(opts.providerId);
  const gpt = parseChatgptChoice(opts.providerId);
  let credentials: { apiKey: string; baseUrl: string; headers?: Record<string, string> } | undefined;
  let provider: import("../../providers/ai").AiProvider | null;
  let model: string | undefined;
  let access: Awaited<ReturnType<typeof aiAccessFor>>;
  try {
    if (own || gpt) {
      credentials = own ? await keyCredentials(opts.userId, own.provider) : await chatgptCredentials(opts.userId);
      provider = own ? customProvider : chatgptProvider;
      model = own ? own.model : gpt!;
      access = { mode: "byo", planId: null, record: async () => undefined };
    } else {
      access = await aiAccessFor(opts.userId);
      const chosen = parseChoice(opts.providerId);
      const byo = access.byo;
      provider = byo ? customProvider : chosen.provider;
      model = byo ? byo.model : chosen.model;
      if (byo) credentials = { apiKey: byo.apiKey, baseUrl: byo.baseUrl };
      if (!provider || (!byo && (provider.hidden || provider.runtime !== "server" || !provider.isAvailable())))
        return { ok: false, status: 400, error: "That AI isn’t available on this server." };
      // Only models the provider itself lists may be used, so a crafted id can't pick an arbitrary model.
      if (!byo && model && !(await provider.models?.().catch(() => []))?.some((m) => m.id === model))
        return { ok: false, status: 400, error: "That model isn’t available." };
    }
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, status: e.status, error: e.message, ...(e.message === NO_PLAN ? { code: NO_PLAN_CODE } : {}) };
    throw e;
  }
  const mode = provider.can?.includes("think") ? (opts.mode ?? "quick") : "quick";
  const mayWeb = (opts.cards ?? 1) >= 3 && provider.can?.includes("web") === true;
  const web: AiRequest["web"] = !mayWeb ? undefined : mode === "deep" ? "required" : opts.web ? "auto" : undefined;
  // A second AI, when this server has one, helps ours: it never sees what is sent to a model the person connected themselves.
  const helper = provider.can?.length && nvidiaProvider.isAvailable() ? nvidiaProvider : null;
  const seeing = provider.can?.includes("photos") ? [helper, provider].filter((p) => p !== null) : [];
  const photos = await readPhotos(opts.userId, seeing, rows, latestPrompt.text, opts.signal);
  // The model is bad at calendar arithmetic ("next Tuesday", "the 20th"), so it gets a ready list of the coming dates instead.
  const [health, profile, zoho, google, memoryActive, files, chat] = await Promise.all([
    healthContextFor(opts.userId, opts.localDate),
    db.from("profiles").select("preferences").maybeSingle(),
    // Only the ids of the services they picked: no Zoho data ever reaches the model. A failed lookup means "not connected" for this reply.
    zohoStatus(opts.userId).catch(() => null),
    // The same for Gmail, Google Calendar and Google Drive (Google sign-in): which apps are connected, never their content.
    composioStatus(opts.userId).catch(() => null),
    // Check if long-term semantic memory is enabled and not paused
    isMemoryActive(opts.userId).catch(() => false),
    filesFor(opts.userId, rows, photos),
    opts.followUps ? db.from("chats").select("title,created_at,parent_id").eq("id", opts.chatId).maybeSingle() : null,
  ]);

  let memoryContext = "";
  if (memoryActive) {
    try {
      const retrieval = await retrieveConversationMemories(opts.userId, latestPrompt.text, {
        topK: MEMORY_CONFIG.topK,
        minSimilarity: MEMORY_CONFIG.minSimilarity,
      });
      if (retrieval.available && retrieval.memories.length > 0) {
        // Exclude memories from the current chat to prevent redundant context
        const relevant = retrieval.memories.filter((m) => m.conversationId !== opts.chatId);
        if (relevant.length > 0) {
          memoryContext = formatUntrustedMemoryContext(relevant);
        }
      }
    } catch {
      // Memory store hiccups must never block normal chat
      memoryContext = "";
    }
  }

  const googleApps = google?.apps.filter((a) => a.state === "connected").map((a) => a.app) ?? [];
  const cards = (opts.cards ?? 1) >= 2;
  const mailbox = googleApps.includes("gmail") || (zoho?.connected === true && zoho.services.includes("mail"));
  const googleLine = google?.configured ? `\n${composioLine(googleApps, cards)}` : "";
  // A chat that has just begun gets a name from the assistant, unless it had one before (a cleared chat keeps its own).
  const begun = chat?.data as { title: string; created_at: string; parent_id: string | null } | null | undefined;
  const isNew = begun && all.length === 1 && Date.now() - new Date(begun.created_at).getTime() < LIMITS.newChatMs;
  // A sub chat starts with its main chat's name; its first own question gives it one.
  const isNewSub = begun?.parent_id && begun.title.endsWith(SUB_CHAT_MARK);
  const untitled = isNew || isNewSub ? begun.title : null;
  const extra = [
    cards ? cardsLine(mailbox) : "",
    (opts.cards ?? 1) >= 3 ? youDoLine(googleApps.includes("gmail"), googleApps.includes("googlecalendar")) : "",
    (opts.cards ?? 1) >= 3 && all.slice(-6).some((m) => WIDGET_WORD.test(m.body)) ? WIDGET_CHAT_LINE : "",
    files.size ? FILES_LINE : "",
    savedLine(all),
    earlierLine(older, latestPrompt.text),
    opts.followUps ? FOLLOW_UPS_LINE : "",
    untitled !== null ? (isNewSub ? SUB_TITLE_LINE : TITLE_LINE) : "",
  ].filter(Boolean);
  const memoryLine = memoryContext ? `\n${memoryContext}` : "";
  const persona = personaLine((profile.data as { preferences?: { role?: unknown; writeTone?: unknown } } | null)?.preferences);
  const compose = (withWeb: boolean): AiMessage[] => {
    const rules = [...extra, mayWeb ? webLine(withWeb) : "", withWeb && mode === "deep" ? DEEP_LINE : ""].filter(Boolean);
    return [
    { role: "system", content: `${CHAT_PROMPT.system} ${organiseLine(opts.lists === true, latestPrompt.text.length > LIMITS.longMessage)} ${calendarFor(opts.localDate)}${health ? `\n${health}` : ""}${persona ? `\n${persona}` : ""}${zoho?.configured ? `\n${zohoLine(zoho.connected ? zoho.services : [])}` : ""}${googleLine}${memoryLine}${rules.length ? `\n${rules.join("\n")}` : ""}` },
    ...(latestPrompt.risk.suspicious ? [{ role: "system" as const, content: SUSPICIOUS_PROMPT_GUARD }] : []),
    ...rows.map((m, index) => ({
      role: m.role,
      content: `${index === rows.length - 1 ? latestPrompt.text : asHistory(m.body).slice(0, LIMITS.charsPerMessage)}${files.get(m.id) ?? ""}`,
    })),
    ...(opts.followUps ? [{ role: "system" as const, content: FOLLOW_UPS_REMINDER }] : []),
    ];
  };
  // Who answers, best first. The helper takes a question to think about that needs no web, and stands in when our AI is at its limit.
  const line: { provider: import("../../providers/ai").AiProvider; web: AiRequest["web"]; model?: string }[] = [{ provider, web, model }];
  if (helper) line[mode === "think" && !web ? "unshift" : "push"]({ provider: helper, web: undefined });

  // Pull the first piece before replying, so a configuration or rate-limit problem becomes a proper error response.
  let it!: AsyncIterator<AiChunk>;
  let step!: IteratorResult<AiChunk>;
  let answering = provider;
  let promptChars = 0;
  let failure: unknown = null;
  for (const turn of line) {
    const messages = compose(turn.web !== undefined);
    promptChars = messages.reduce((n, m) => n + m.content.length, 0);
    it = turn.provider.stream({ messages, model: turn.model, signal: opts.signal, effort: EFFORT[mode], web: turn.web, ...(credentials ? { credentials } : {}) })[Symbol.asyncIterator]();
    try {
      step = await it.next();
      answering = turn.provider;
      failure = null;
      break;
    } catch (e) {
      // The first problem is the one worth telling: it is about the AI the person chose.
      failure ??= e;
    }
  }
  if (failure) {
    const err = failure instanceof AiProviderError ? failure : null;
    return { ok: false, status: err?.code === "rate_limited" ? 429 : 502, error: err?.message ?? "The AI couldn’t answer that." };
  }

  const enc = new TextEncoder();
  let full = "";
  const trail = new WebTrail();
  const save = async () => {
    const text = full.trim().slice(0, LIMITS.savedChars);
    if (!text) return;
    const { error } = await db.from("chat_messages").insert({ chat_id: opts.chatId, role: "assistant", body: text });
    if (error) throw error;
    if (old) await db.from("chat_messages").delete().eq("id", old.id);
    await db.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", opts.chatId);
  };

  let cancelled = false;
  let usage: AiUsage | undefined;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let completed = false;
      try {
        while (!step.done) {
          if (step.value.type === "text") {
            const text = trail.push(step.value.text);
            full += text;
            if (text) controller.enqueue(enc.encode(text));
          }
          // Shown while the answer is on its way, never part of it.
          if (step.value.type === "web") controller.enqueue(enc.encode(trail.step(step.value)));
          if (step.value.type === "done") usage = step.value.usage;
          step = await it.next();
        }
        completed = step.done;
      } catch {
        // A broken stream still keeps whatever was already written.
      } finally {
        const { text, title } = takeFollowUps(full + trail.end());
        full = text;
        // Never tidy an interrupted generation: an incomplete answer must not turn into a draft.
        if (completed && !cancelled) {
          // The assistant message just before the user's latest one, for "save that" follow-ups.
          const before = rows.length >= 2 && rows[rows.length - 2].role === "assistant" ? rows[rows.length - 2].body : "";
          full = settleBlocks(full, before, latestPrompt.text, opts.localDate);
        }
        if (full.trim()) full = withSources(full, trail, LIMITS.savedChars);
        // A second try that was stopped or broke off never takes the place of a complete answer.
        if (!old || (completed && !cancelled)) await save().catch(() => undefined);
        if (completed && title && untitled !== null) await db.from("chats").update({ title }).eq("id", opts.chatId).eq("title", untitled);
        if (completed && !cancelled && full.trim()) {
          void scheduleMemoryTurnIndexing({
            userId: opts.userId,
            chatId: opts.chatId,
            userText: latestPrompt.text,
            assistantText: full,
          }).catch(() => undefined);
        }
        // Count what the answer used, even a stopped one; providers that don't report usage get an estimate.
        await access
          .record(addUsage(usage ?? { inputTokens: estimateTokens(promptChars), outputTokens: estimateTokens(full.length) }, photos?.usage), answering.id)
          .catch(() => undefined);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      cancelled = true;
      void it.return?.();
    },
  });
  return { ok: true, stream };
}
