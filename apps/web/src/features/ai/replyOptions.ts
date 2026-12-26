"use client";
import { useSyncExternalStore } from "react";
import { REPLY_MODES, type ReplyMode } from "@untitled/logic";

/** How the next answers are made: with the web or without, and how much work goes into them. Remembered in this browser. */
export type ReplyOptions = { web: boolean; mode: ReplyMode };
const KEY = "up_ai_reply";
const DEFAULT: ReplyOptions = { web: true, mode: "quick" };
let current: ReplyOptions | null = null;
const listeners = new Set<() => void>();

export function readReplyOptions(): ReplyOptions {
  if (current) return current;
  current = DEFAULT;
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<ReplyOptions> | null;
    if (v) current = { web: v.web !== false, mode: REPLY_MODES.find((m) => m.id === v.mode && m.id !== "deep")?.id ?? "quick" };
  } catch {
    /* storage unavailable: the defaults */
  }
  return current;
}

export function setReplyOptions(change: Partial<ReplyOptions>) {
  current = { ...readReplyOptions(), ...change };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export const useReplyOptions = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readReplyOptions,
    () => DEFAULT,
  );
