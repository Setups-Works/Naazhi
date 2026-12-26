/**
 * The contract every AI provider implements. The AI orchestrator (src/server/services/ai) talks only to this
 * interface, so adding a provider never touches feature code.
 */

export type AiRole = "system" | "user" | "assistant";
export type AiMessage = { role: AiRole; content: string };

/** How long a model thinks before it writes. Providers without such a setting ignore it. */
export type AiEffort = "low" | "medium" | "high";
/** What a provider can do besides answering text; the composer offers only what the chosen AI can do. */
export type AiAbility = "web" | "think" | "photos";

export type AiRequest = {
  messages: AiMessage[];
  /** Provider-specific model id; the provider picks a default when omitted. */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  effort?: AiEffort;
  /** Let the model search the web: "auto" when it needs to, "required" always. Ignored by providers that can't. */
  web?: "auto" | "required";
  /** Lets the caller cancel a streaming request (user pressed Stop, navigated away). */
  signal?: AbortSignal;
  /** Settings a provider adds when it passes its request on to another one (see nvidia/). */
  extra?: Record<string, unknown>;
  /** For providers that run on a person's own key: their key and the provider's fixed address, for this one request only. */
  credentials?: { apiKey: string; baseUrl: string; /** Extra headers the provider needs with this credential (ChatGPT's account id). */ headers?: Record<string, string> };
};

export type AiUsage = { inputTokens: number; outputTokens: number };

/** Streamed pieces of an answer. `done` arrives once, last, with token usage when the provider reports it. */
export type AiChunk =
  | { type: "text"; text: string }
  /** The model starts something on the web (`page` absent), or got a page back. Pages are numbered in the order they came: citations use that number. */
  | { type: "web"; action: "search" | "read" | "find"; index: number; query?: string; page?: AiWebPage }
  | { type: "done"; usage?: AiUsage };

/** What came back from the web. It is untrusted text; only addresses and titles are used, to show where an answer comes from. */
export type AiWebPage = { output: string; results: { title: string; url: string }[] };

export type AiModel = { id: string; label: string };

export interface AiProvider {
  /** Stable id stored in the database (e.g. "groq"). Never rename it once data exists. */
  readonly id: string;
  readonly label: string;
  /** One line shown under the name in the model picker (e.g. which model answers). */
  readonly note: string;
  /**
   * Where the provider runs. "server" providers use a secret key and are called from src/server.
   * "client" providers (Puter.js) run in the browser and must be called from client code.
   */
  readonly runtime: "server" | "client";
  /** True for providers the plan chooses, which never appear in the model picker. */
  readonly hidden?: boolean;
  /** False until the provider is implemented and configured. The UI greys unavailable providers out. */
  isAvailable(): boolean;
  /** The models a person can pick from, when the provider offers several. Absent = one fixed model. */
  models?(signal?: AbortSignal): Promise<AiModel[]>;
  /** What it can do besides text answers. Absent = nothing more. */
  readonly can?: readonly AiAbility[];
  /** Describes pictures in words for models that can't see them. */
  describePhotos?(req: { question: string; photos: string[]; signal?: AbortSignal }): Promise<{ text: string; usage?: AiUsage }>;
  /** Stream an answer. Throws `AiProviderError` on failure. */
  stream(req: AiRequest): AsyncIterable<AiChunk>;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly providerId: string,
    public readonly code: "not_implemented" | "not_configured" | "rate_limited" | "failed" = "failed",
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
