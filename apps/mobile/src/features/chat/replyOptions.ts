import AsyncStorage from "@react-native-async-storage/async-storage";
import { REPLY_MODES, type ReplyMode } from "@untitled/logic";
import { useSyncExternalStore } from "react";

/** How the next answers are made: with the web or without, and how much work goes into them. Remembered on this device (the web has its own copy). */
export type ReplyOptions = { web: boolean; mode: ReplyMode };
const KEY = "up_ai_reply";
let current: ReplyOptions = { web: true, mode: "quick" };
let loaded = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

function load() {
  if (loaded) return;
  loaded = true;
  void AsyncStorage.getItem(KEY)
    .then((raw) => {
      const v = JSON.parse(raw ?? "null") as Partial<ReplyOptions> | null;
      if (!v) return;
      current = { web: v.web !== false, mode: REPLY_MODES.find((m) => m.id === v.mode && m.id !== "deep")?.id ?? "quick" };
      tell();
    })
    .catch(() => undefined);
}

export const readReplyOptions = () => current;

export function setReplyOptions(change: Partial<ReplyOptions>) {
  loaded = true;
  current = { ...current, ...change };
  tell();
  void AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => undefined);
}

export const useReplyOptions = () =>
  useSyncExternalStore((l) => {
    load();
    listeners.add(l);
    return () => listeners.delete(l);
  }, readReplyOptions);
