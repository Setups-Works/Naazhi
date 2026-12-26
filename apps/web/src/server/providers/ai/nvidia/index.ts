import "server-only";
import { serverEnv } from "../../../../config/env";
import { customProvider } from "../custom";
import { thinkStripper } from "../thinkTags";
import { AiProviderError, type AiChunk, type AiProvider, type AiRequest } from "../types";

const BASE = "https://integrate.api.nvidia.com/v1";
const MAX_TOKENS = 8192;
/** Best first. NVIDIA adds and retires models, so these are shapes of names matched against its live list, not fixed ids. */
const THINKS = [/nemotron[^/]*super(?!.*-vl)/i, /nemotron[^/]*super/i, /nemotron[^/]*ultra/i, /kimi/i, /glm/i, /qwen/i];
const SEES = [/nemotron[^/]*-vl-/i, /omni/i, /vision/i, /gemma-3/i];
const NOT_CHAT = /embed|guard|safety|reward|retriever/i;
const g = globalThis as unknown as { __nvidiaModels?: { ids: string[]; at: number } };

async function modelFor(shapes: RegExp[], signal?: AbortSignal): Promise<string> {
  if (!g.__nvidiaModels || Date.now() - g.__nvidiaModels.at > 10 * 60_000) {
    const res = await fetch(`${BASE}/models`, { signal }).catch(() => null);
    if (!res?.ok) throw new AiProviderError("Couldn’t read the model list.", "nvidia");
    const { data } = (await res.json()) as { data?: { id: string }[] };
    g.__nvidiaModels = { ids: (data ?? []).map((m) => m.id).filter((id) => !NOT_CHAT.test(id)), at: Date.now() };
  }
  for (const s of shapes) {
    const id = g.__nvidiaModels.ids.find((x) => s.test(x));
    if (id) return id;
  }
  throw new AiProviderError("NVIDIA has no model for this right now.", "nvidia", "not_configured");
}

const key = () => {
  const k = serverEnv().nvidiaApiKey;
  if (!k) throw new AiProviderError("NVIDIA isn’t set up on this server.", "nvidia", "not_configured");
  return k;
};

/**
 * NVIDIA's hosted models (build.nvidia.com), called from the server with NVIDIA_API_KEY. It helps the main AI and is never a choice of
 * its own: it thinks longer, looks at pictures, and answers when the main AI is at its limit (see services/ai/chat.ts). It can't search
 * the web. Without the key nothing changes.
 */
export const nvidiaProvider: AiProvider = {
  id: "nvidia",
  label: "NVIDIA",
  note: "Longer thinking and pictures",
  runtime: "server",
  hidden: true,
  isAvailable: () => Boolean(serverEnv().nvidiaApiKey),
  can: ["think", "photos"],

  async *stream(req: AiRequest): AsyncGenerator<AiChunk> {
    const apiKey = key();
    const strip = thinkStripper();
    try {
      const model = serverEnv().nvidiaThinkModel ?? (await modelFor(THINKS, req.signal));
      // NVIDIA takes OpenAI-style requests; the address is fixed here, never taken from a person.
      const from = customProvider.stream({ messages: req.messages, model, signal: req.signal, credentials: { apiKey, baseUrl: BASE }, extra: { max_tokens: req.maxTokens ?? MAX_TOKENS, temperature: req.temperature ?? 0.6 } });
      for await (const c of from) {
        if (c.type === "done") {
          const rest = strip.end();
          if (rest) yield { type: "text", text: rest };
          yield c;
        } else if (c.type === "text") {
          const text = strip.push(c.text);
          if (text) yield { type: "text", text };
        }
      }
    } catch (e) {
      if (e instanceof AiProviderError && e.providerId === "nvidia") throw e;
      const limited = e instanceof AiProviderError && e.code === "rate_limited";
      throw new AiProviderError(limited ? "The AI is rate limiting requests. Try again in a moment." : "The AI couldn’t answer that.", "nvidia", limited ? "rate_limited" : "failed");
    }
  },

  async describePhotos({ question, photos, signal }) {
    const apiKey = key();
    const model = serverEnv().nvidiaPhotoModel ?? (await modelFor(SEES, signal));
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model, temperature: 0.2, max_tokens: 4096, messages: [{ role: "user", content: [{ type: "text", text: question }, ...photos.map((url) => ({ type: "image_url", image_url: { url } }))] }] }),
      signal,
    }).catch(() => null);
    if (!res?.ok) throw new AiProviderError("Couldn’t look at the picture.", "nvidia", res?.status === 429 ? "rate_limited" : "failed");
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const strip = thinkStripper();
    const text = strip.push(j.choices?.[0]?.message?.content ?? "") + strip.end();
    return { text: text.trim(), usage: j.usage ? { inputTokens: j.usage.prompt_tokens ?? 0, outputTokens: j.usage.completion_tokens ?? 0 } : undefined };
  },
};
