import "server-only";
import { estimateTokens, NO_PLAN_CODE } from "@untitled/logic/billing";
import { AiProviderError, parseChoice, type AiChunk, type AiMessage, type AiUsage } from "../../providers/ai";
import { customProvider } from "../../providers/ai/custom";
import { chatgptProvider } from "../../providers/ai/chatgpt";
import { parseChatgptChoice, parseOwnChoice } from "@untitled/logic/aiConnections";
import { chatgptCredentials, keyCredentials } from "./connections.service";
import { ServiceError } from "../../errors";
import { aiAccessFor, NO_PLAN } from "../billing/billing.service";
import { redis } from "../../redis";
import { userDb } from "../../db/builders";
import { calendarFor } from "../../../lib/dates";
import { healthContextFor } from "../health/health.service";
import { zohoStatus } from "../integrations/zoho";
import { CHAT_PROMPT, personaLine, zohoLine } from "./prompts/chat";
import { composioStatus } from "../composio";
import { composioLine } from "./prompts/composio";
import { SUSPICIOUS_PROMPT_GUARD, validateStoredUserPrompt } from "./promptValidation";
import { retrieveConversationMemories } from "../../repositories/conversation-memory.repository";
import { isMemoryActive } from "../memory/memory-preferences.service";
import { formatUntrustedMemoryContext, MEMORY_CONFIG } from "../memory/memory-config";
import { scheduleMemoryTurnIndexing } from "../memory/memory-indexing.service";

/** Limits live here (not in routes) so every caller gets the same behaviour. */
const LIMITS = { historyMessages: 20, charsPerMessage: 6000, repliesPerMinute: 20, savedChars: 19000 } as const;

/** The field of each draft kind that holds its text, where {{reply}} and {{previous}} may stand in for it. */
const TEXT_FIELD: Record<string, string> = { note: "body", zoho_mail: "body", zoho_cliq: "text", gmail_send: "body" };

const DRAFT_BLOCK = /<create-item>([\s\S]*?)<\/create-item>/g;

/**
 * Tidies the draft blocks of a finished reply, in a way that doesn't depend on the language or topic of the conversation:
 * - a block whose JSON is broken (code pasted into a JSON string almost always breaks it) is dropped, so it can't surface as an empty draft;
 * - a note, email or chat-message draft whose text is the placeholder `{{reply}}` or `{{previous}}` gets the reply text itself, so whatever the assistant wrote (code, a plan,
 *   a recipe) is saved exactly as shown, without being squeezed through JSON.
 */
export function settleBlocks(full: string, previous: string): string {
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
    try {
      a = JSON.parse(json) as typeof a;
    } catch {
      return rescue(json);
    }
    // The placeholders stand for text, wherever the draft keeps its text: a note's body, an email's body, a chat message's text.
    // Without this an email draft showed a literal {{previous}} as its body.
    const field = a.kind ? TEXT_FIELD[a.kind] : undefined;
    const raw = field ? a[field] : undefined;
    const text = field && typeof raw === "string" ? body[raw.trim()] : undefined;
    return text && field ? `<create-item>${JSON.stringify({ ...a, [field]: text })}</create-item>` : all;
  });
  const open = tidy.lastIndexOf("<create-item>");
  return open < 0 || tidy.includes("</create-item>", open)
    ? tidy
    : `${tidy.slice(0, open).trimEnd()}\n${rescue(tidy.slice(open))}`.trimEnd();
}

export type ChatReply = { ok: true; stream: ReadableStream<Uint8Array> } | { ok: false; status: number; error: string; code?: string };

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
  signal?: AbortSignal;
}): Promise<ChatReply> {
  if (!(await underRateLimit(opts.userId)))
    return { ok: false, status: 429, error: "You’re sending messages very fast. Wait a moment and try again." };

  const db = userDb(opts.userId);
  const { data } = await db
    .from("chat_messages")
    .select("role,body")
    .eq("chat_id", opts.chatId)
    .order("created_at", { ascending: false })
    .limit(LIMITS.historyMessages);
  const rows = ((data ?? []) as { role: "user" | "assistant"; body: string }[]).reverse();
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
  // The model is bad at calendar arithmetic ("next Tuesday", "the 20th"), so it gets a ready list of the coming dates instead.
  const [health, profile, zoho, google, memoryActive] = await Promise.all([
    healthContextFor(opts.userId, opts.localDate),
    db.from("profiles").select("preferences").maybeSingle(),
    // Only the ids of the services they picked: no Zoho data ever reaches the model. A failed lookup means "not connected" for this reply.
    zohoStatus(opts.userId).catch(() => null),
    // The same for Gmail, Google Calendar and Google Drive (Google sign-in): which apps are connected, never their content.
    composioStatus(opts.userId).catch(() => null),
    // Check if long-term semantic memory is enabled and not paused
    isMemoryActive(opts.userId).catch(() => false),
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
  const googleLine = google?.configured ? `\n${composioLine(googleApps)}` : "";
  const memoryLine = memoryContext ? `\n${memoryContext}` : "";
  const persona = personaLine((profile.data as { preferences?: { role?: unknown; writeTone?: unknown } } | null)?.preferences);
  const messages: AiMessage[] = [
    { role: "system", content: `${CHAT_PROMPT.system} ${calendarFor(opts.localDate)}${health ? `\n${health}` : ""}${persona ? `\n${persona}` : ""}${zoho?.configured ? `\n${zohoLine(zoho.connected ? zoho.services : [])}` : ""}${googleLine}${memoryLine}` },
    ...(latestPrompt.risk.suspicious ? [{ role: "system" as const, content: SUSPICIOUS_PROMPT_GUARD }] : []),
    ...rows.map((m, index) => ({
      role: m.role,
      content: index === rows.length - 1 ? latestPrompt.text : m.body.slice(0, LIMITS.charsPerMessage),
    })),
  ];
  const it = provider
    .stream({ messages, model, signal: opts.signal, ...(credentials ? { credentials } : {}) })
    [Symbol.asyncIterator]();
  const promptChars = messages.reduce((n, m) => n + m.content.length, 0);

  // Pull the first piece before replying, so a configuration or rate-limit problem becomes a proper error response.
  let step: IteratorResult<AiChunk>;
  try {
    step = await it.next();
  } catch (e) {
    const err = e instanceof AiProviderError ? e : null;
    return { ok: false, status: err?.code === "rate_limited" ? 429 : 502, error: err?.message ?? "The AI couldn’t answer that." };
  }

  const enc = new TextEncoder();
  let full = "";
  const save = async () => {
    const text = full.trim().slice(0, LIMITS.savedChars);
    if (!text) return;
    await db.from("chat_messages").insert({ chat_id: opts.chatId, role: "assistant", body: text });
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
            full += step.value.text;
            controller.enqueue(enc.encode(step.value.text));
          }
          if (step.value.type === "done") usage = step.value.usage;
          step = await it.next();
        }
        completed = step.done;
      } catch {
        // A broken stream still keeps whatever was already written.
      } finally {
        // Never tidy an interrupted generation: an incomplete answer must not turn into a draft.
        if (completed && !cancelled) {
          // The assistant message just before the user's latest one, for "save that" follow-ups.
          const before = rows.length >= 2 && rows[rows.length - 2].role === "assistant" ? rows[rows.length - 2].body : "";
          full = settleBlocks(full, before);
        }
        await save().catch(() => undefined);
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
          .record(usage ?? { inputTokens: estimateTokens(promptChars), outputTokens: estimateTokens(full.length) }, provider.id)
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
