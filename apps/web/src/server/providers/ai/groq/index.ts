import "server-only";
import { serverEnv } from "../../../../config/env";
import { AiProviderError, type AiChunk, type AiMessage, type AiProvider, type AiRequest, type AiUsage } from "../types";

const BASE = "https://api.groq.com/openai/v1";
// Models that don't answer chat messages (speech, text-to-speech, safety classifiers, …).
const NOT_CHAT = /whisper|orpheus|tts|guard|safeguard|embed|allam/i;
const MAX_TOKENS = 4096;
/** Room for a researched report, which also spends more on thinking. */
const MAX_TOKENS_LONG = 8192;
/** The models that take a reasoning setting are also the ones that can use Groq's browser search. */
const REASONING_MODELS = /gpt-oss/i;
const g = globalThis as unknown as { __groqModels?: { ids: string[]; seeing: string[]; at: number } };

/**
 * The chat models this key can use. Groq retires and adds models often, so none is hard-coded: we ask Groq and keep the
 * answer for 10 minutes. Largest context window first, then the biggest "<n>b" size, so the first entry is the best default.
 */
const chatModels = async (key: string, signal?: AbortSignal) => (await readModels(key, signal)).ids;

async function readModels(key: string, signal?: AbortSignal): Promise<{ ids: string[]; seeing: string[] }> {
  if (g.__groqModels && Date.now() - g.__groqModels.at < 10 * 60_000) return g.__groqModels;
  const res = await fetch(`${BASE}/models`, { headers: { authorization: `Bearer ${key}` }, signal });
  if (!res.ok) throw new AiProviderError("Couldn’t read the model list.", "groq", res.status === 429 ? "rate_limited" : "failed");
  const { data } = (await res.json()) as { data?: { id: string; active?: boolean; context_window?: number; input_modalities?: string[] }[] };
  const size = (id: string) => Number(id.match(/(\d+(?:\.\d+)?)b\b/i)?.[1] ?? 0);
  const chat = (data ?? [])
    .filter((m) => m.active !== false && !NOT_CHAT.test(m.id))
    .sort((a, b) => (b.context_window ?? 0) - (a.context_window ?? 0) || size(b.id) - size(a.id) || a.id.localeCompare(b.id));
  const ids = chat.map((m) => m.id);
  const seeing = chat.filter((m) => m.input_modalities?.includes("image")).map((m) => m.id);
  if (!ids.length) throw new AiProviderError("This key has no chat model available.", "groq", "not_configured");
  g.__groqModels = { ids, seeing, at: Date.now() };
  return g.__groqModels;
}

/** GROQ_MODEL wins when set; otherwise the best model the key can use. */
async function resolveModel(key: string, signal?: AbortSignal): Promise<string> {
  const fixed = process.env.GROQ_MODEL?.trim();
  return fixed || (await chatModels(key, signal))[0];
}

/** One step of the browser tool. It is sent twice: when it starts (no output) and when its page is there. */
type ToolStep = { name?: string; index?: number; arguments?: string; output?: string | null; search_results?: { results?: { title?: string; url?: string }[] } | null };

function webChunk(t: ToolStep): AiChunk | null {
  const action = t.name === "browser.search" ? "search" : t.name === "browser.open" ? "read" : t.name === "browser.find" ? "find" : null;
  if (!action || typeof t.index !== "number") return null;
  let query: string | undefined;
  try {
    const q = (JSON.parse(t.arguments ?? "{}") as { query?: unknown }).query;
    if (typeof q === "string") query = q;
  } catch {
    /* the step is still worth showing without its words */
  }
  const results = (t.search_results?.results ?? []).flatMap((r) => (r.url ? [{ title: r.title ?? "", url: r.url }] : []));
  return { type: "web", action, index: t.index, query, ...(t.output || results.length ? { page: { output: t.output ?? "", results } } : {}) };
}

type Delta = {
  choices?: { delta?: { content?: string; executed_tools?: ToolStep[] }; finish_reason?: string | null }[];
  x_groq?: { usage?: { prompt_tokens?: number; completion_tokens?: number } };
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

/**
 * Groq, called from the server with GROQ_API_KEY (the key never reaches the browser). Uses Groq's OpenAI-compatible chat
 * completions endpoint with streaming and yields text chunks as they arrive, then one `done` chunk with token usage.
 * The model can be changed with GROQ_MODEL.
 */
/**
 * The same conversation with less of its past: the instructions and the newest question stay whole, older messages keep their beginning and
 * end, and only the last few stay. For a key whose limit is smaller than the chat has grown; better than a chat that can't go on.
 */
export function shorten(messages: AiMessage[]): AiMessage[] {
  const newest = messages.findLastIndex((m) => m.role === "user");
  const past = messages.flatMap((m, i) => (m.role !== "system" && i < newest ? [i] : []));
  const kept = new Set(past.slice(-4));
  return messages.flatMap((m, i) => {
    if (m.role === "system" || i >= newest) return [m];
    if (!kept.has(i)) return [];
    return [m.content.length > 700 ? { ...m, content: `${m.content.slice(0, 450)} […] ${m.content.slice(-200)}` } : m];
  });
}

export const groqProvider: AiProvider = {
  id: "groq",
  label: "Default model",
  note: "Free model",
  runtime: "server",
  isAvailable: () => Boolean(serverEnv().groqApiKey),
  can: ["web", "think", "photos"],

  async models(signal) {
    const key = serverEnv().groqApiKey;
    if (!key) return [];
    // The org prefix ("openai/gpt-oss-120b") is noise in a picker; the model name is what people recognise.
    return (await chatModels(key, signal)).map((id) => ({ id, label: id.split("/").pop() ?? id }));
  },

  async *stream(req: AiRequest): AsyncGenerator<AiChunk> {
    const key = serverEnv().groqApiKey;
    if (!key) throw new AiProviderError("The AI isn’t configured on this server.", "groq", "not_configured");

    let res: Response;
    try {
      let modelId = req.model || (await resolveModel(key, req.signal));
      // Searching and longer thinking only work with some models: another choice gives way to the best one that can, for this answer.
      const special = req.web || (req.effort && req.effort !== "low");
      if (special && !REASONING_MODELS.test(modelId)) modelId = (await chatModels(key, req.signal)).find((id) => REASONING_MODELS.test(id)) ?? modelId;
      let reasons = REASONING_MODELS.test(modelId);
      let messages = req.messages;
      const send = () =>
        fetch(`${BASE}/chat/completions`, {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({
            model: modelId,
            messages,
            temperature: req.temperature ?? 0.6,
            // Reasoning models spend part of this budget thinking before they write the answer, so keep it generous: a budget that
            // runs out mid-answer cuts off the <create-item> draft blocks, which always come last.
            max_tokens: req.maxTokens ?? (reasons && req.effort === "high" ? MAX_TOKENS_LONG : MAX_TOKENS),
            // Chat answers don't need long deliberation; low effort leaves the budget for the answer and its draft blocks. Only models
            // that support the setting get it (others reject unknown parameters).
            ...(reasons ? { reasoning_effort: req.effort ?? "low" } : {}),
            ...(reasons && req.web ? { tools: [{ type: "browser_search" }], tool_choice: req.web } : {}),
            stream: true,
          }),
          signal: req.signal,
        });
      res = await send();
      // Larger than this key may ever send at once: waiting doesn't help, a shorter past does.
      if (res.status === 413) {
        messages = shorten(messages);
        res = await send();
      }
      // Groq's per-minute limits clear quickly: when it says to wait only a few seconds, wait and try again (twice at most)
      // instead of showing an error for something that fixes itself.
      for (let tries = 0; res.status === 429 && tries < 2; tries++) {
        const wait = Number(res.headers.get("retry-after"));
        if (!Number.isFinite(wait) || wait > 8) break;
        await new Promise((r) => setTimeout(r, Math.max(wait, 1) * 1000));
        res = await send();
      }
      // Every model has its own limits, also for a whole day. When this one is out for longer, the other one of its kind answers.
      if (res.status === 429) {
        const other = (await chatModels(key, req.signal).catch(() => [])).find((id) => REASONING_MODELS.test(id) && id !== modelId);
        if (other) {
          modelId = other;
          reasons = true;
          res = await send();
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      if (e instanceof AiProviderError) throw e;
      throw new AiProviderError("Couldn’t reach the AI.", "groq", "failed");
    }

    if (!res.ok || !res.body) {
      // Never include the provider's response body in what we throw: it can echo parts of the request.
      throw new AiProviderError(
        res.status === 429 ? (Number(res.headers.get("retry-after")) > 120 ? "The AI has reached its limit for now. Try again later, or pick another model." : "The AI is rate limiting requests. Try again in a moment.") : res.status === 413 ? "This is too long for the AI right now. Start a new chat, or send less at once." : "The AI couldn’t answer that.",
        "groq",
        res.status === 429 ? "rate_limited" : "failed",
      );
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let usage: { inputTokens: number; outputTokens: number } | undefined;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") continue;
          let j: Delta;
          try {
            j = JSON.parse(data) as Delta;
          } catch {
            continue;
          }
          for (const t of j.choices?.[0]?.delta?.executed_tools ?? []) {
            const chunk = webChunk(t);
            if (chunk) yield chunk;
          }
          const text = j.choices?.[0]?.delta?.content;
          if (text) yield { type: "text", text };
          const u = j.x_groq?.usage ?? j.usage;
          if (u) usage = { inputTokens: u.prompt_tokens ?? 0, outputTokens: u.completion_tokens ?? 0 };
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      throw new AiProviderError("The reply was interrupted.", "groq", "failed");
    } finally {
      reader.releaseLock();
    }
    yield { type: "done", usage };
  },

  async describePhotos({ question, photos, signal }) {
    const key = serverEnv().groqApiKey;
    if (!key) throw new AiProviderError("The AI isn’t configured on this server.", "groq", "not_configured");
    const model = (await readModels(key, signal)).seeing[0];
    if (!model) throw new AiProviderError("No model here can look at pictures.", "groq", "not_configured");
    let res: Response;
    try {
      res = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 3000,
          messages: [{ role: "user", content: [{ type: "text", text: question }, ...photos.map((url) => ({ type: "image_url", image_url: { url } }))] }],
        }),
        signal,
      });
    } catch {
      throw new AiProviderError("Couldn’t look at the picture.", "groq", "failed");
    }
    if (!res.ok) throw new AiProviderError("Couldn’t look at the picture.", "groq", res.status === 429 ? "rate_limited" : "failed");
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const usage: AiUsage | undefined = j.usage ? { inputTokens: j.usage.prompt_tokens ?? 0, outputTokens: j.usage.completion_tokens ?? 0 } : undefined;
    // Some models write their thinking in front of the answer.
    return { text: (j.choices?.[0]?.message?.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/, "").trim(), usage };
  },
};
