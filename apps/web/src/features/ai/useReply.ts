"use client";
import { reportApi } from "@untitled/api-client";
import { NO_PLAN_CODE } from "@untitled/logic/billing";
import { paced, type ReplyMode } from "@untitled/logic";
import { CHAT_CARDS, takeFollowUps, takeWebSteps, type WebStep } from "@untitled/validation";
import { useCallback, useEffect, useRef, useState } from "react";
import { isoDate } from "../../lib/dates";
import { readReplyOptions, setReplyOptions } from "./replyOptions";

/** An answer on its way: what is written so far, and what is being looked up for it. */
export type Writing = { chatId: string; text: string; steps: WebStep[]; mode: ReplyMode; redo: boolean };

/** A stopped answer is saved by the server a moment after the connection closes. */
const SETTLE_MS = 1200;

/**
 * The assistant's answer to a chat, for the chat page and the chat bubble: asks for it, shows it as it is written, stops it, and keeps
 * the suggested next messages of the answer that just arrived. The server saves the finished answer; `reload` then reads it.
 */
export function useReply({ provider, onError, reload }: { provider: string; onError: (message: string) => void; reload: () => Promise<unknown> }) {
  const [streaming, setStreaming] = useState<Writing | null>(null);
  const [followUps, setFollowUps] = useState<{ chatId: string; items: string[] } | null>(null);
  const [needsPlan, setNeedsPlan] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const stop = useCallback(() => abort.current?.abort(), []);

  async function reply(chatId: string, { redo = false } = {}) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const { web, mode } = readReplyOptions();
    if (mode === "deep") setReplyOptions({ mode: "quick" });
    const now = { chatId, redo, mode };
    setStreaming({ ...now, text: "", steps: [] });
    setFollowUps(null);
    setNeedsPlan(false);
    const drawing = paced((so: string) => {
      const seen = takeWebSteps(so);
      setStreaming({ ...now, text: takeFollowUps(seen.text).text, steps: seen.steps });
    });
    try {
      const res = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chatId, provider, localDate: isoDate(), lists: true, followUps: true, cards: CHAT_CARDS, redo, web, mode }),
        signal: controller.signal,
      });
      reportApi("POST", "/api/v1/ai/chat", res);
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
        if (j.code === NO_PLAN_CODE) setNeedsPlan(true);
        else onError(j.error ?? "The AI couldn’t reply. Your message was saved.");
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        drawing.push(text);
      }
      const { followUps: items } = takeFollowUps(takeWebSteps(text).text);
      if (items.length) setFollowUps({ chatId, items });
    } catch {
      if (controller.signal.aborted) await new Promise((r) => setTimeout(r, SETTLE_MS));
      else onError("The AI couldn’t reply. Your message was saved.");
    } finally {
      await reload();
      drawing.end();
      if (abort.current === controller) {
        abort.current = null;
        setStreaming(null);
      }
    }
  }

  return { streaming, followUps, needsPlan, reply, stop, clearFollowUps: () => setFollowUps(null) };
}
