import { reportApi } from "@untitled/api-client";
import { paced } from "@untitled/logic";
import { CHAT_CARDS, takeFollowUps, takeWebSteps, type WebStep } from "@untitled/validation";
import { fetch as streamingFetch } from "expo/fetch";

import type { ReplyOptions } from "./replyOptions";
import { mobileEnv } from "@/config/env";
import { authClient, discardLocalSession } from "@/lib/auth-client";
import { isoDate } from "@/lib/dates";

/**
 * Asks the server for the assistant's reply and reports the text as it streams in. The server saves the finished reply,
 * so callers refetch the messages afterwards. React Native's built-in fetch cannot stream bodies; `expo/fetch` can.
 */
export async function streamReply(opts: {
  chatId: string;
  provider: string;
  signal: AbortSignal;
  /** Write the latest answer again; the old one stays until the new one is complete. */
  redo?: boolean;
  options: ReplyOptions;
  /** The text so far, and what is being looked up on the web for it. */
  onText: (text: string, steps: WebStep[]) => void;
  /** Suggested next messages, once the answer is complete. */
  onFollowUps?: (items: string[]) => void;
}): Promise<{ message: string; code?: string } | null> {
  const cookie = await authClient?.getCookie();
  const res = await streamingFetch(`${mobileEnv.apiBaseUrl}/api/v1/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    credentials: "omit",
    body: JSON.stringify({ chatId: opts.chatId, provider: opts.provider, localDate: isoDate(), lists: true, followUps: true, cards: CHAT_CARDS, redo: opts.redo === true, ...opts.options }),
    signal: opts.signal,
  });
  reportApi("POST", "/api/v1/ai/chat", res);
  if (!res.ok || !res.body) {
    if (res.status === 401) await discardLocalSession();
    const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    return { message: j.error ?? "The AI couldn’t reply. Your message was saved.", code: j.code };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  const drawing = paced((so: string) => {
    const seen = takeWebSteps(so);
    opts.onText(takeFollowUps(seen.text).text, seen.steps);
  });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      drawing.push(text);
    }
  } finally {
    drawing.end();
  }
  opts.onFollowUps?.(takeFollowUps(takeWebSteps(text).text).followUps);
  return null;
}
