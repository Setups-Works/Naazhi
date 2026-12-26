"use client";
import { useEffect, type RefObject } from "react";

/** How close to the end (px) someone must be reading for the chat to keep following the answer. */
const NEAR = 160;

/**
 * Keeps the newest text in view. A new message always scrolls down; while an answer is being written the chat only follows it for someone
 * who is at the end, so scrolling up to read something is never undone. `below` is what appears under a finished answer (the suggestions).
 */
export function useStickToEnd(end: RefObject<HTMLElement | null>, opened: string, writing: string | null | undefined, below = "") {
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [end, opened]);
  useEffect(() => {
    if (writing == null && !below) return;
    const stage = end.current?.closest(".cx-stage");
    if (!stage || stage.scrollHeight - stage.scrollTop - stage.clientHeight < NEAR) end.current?.scrollIntoView({ block: "end" });
  }, [end, writing, below]);
}
