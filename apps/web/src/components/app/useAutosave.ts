"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Calls save(value) shortly after the value stops changing. The first value is never saved. A change still waiting when the editor
 * closes, or when the page is hidden (another tab, the window closing), is saved at once, so the last words typed are never lost.
 * Saves run one after another: a slow older one can't land on top of a newer one.
 */
export function useAutosave<T>(value: T, save: (v: T) => Promise<unknown>, delay = 800, resetKey?: unknown) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const first = useRef(true);
  const saveRef = useRef(save);
  saveRef.current = save;
  /** Starts the waiting save now (null when nothing is waiting). */
  const flush = useRef<(() => void) | null>(null);
  const closing = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  // Declared before the effect that schedules saves, so on closing this clean-up runs first and that one knows to leave the save alone.
  useEffect(() => {
    closing.current = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") flush.current?.();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      closing.current = true;
      flush.current?.();
    };
  }, []);

  useEffect(() => {
    first.current = true;
    setStatus("idle");
  }, [resetKey]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setStatus("saving");
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // A failed save (a dropped connection, the server restarting) is retried a few times before the person is told.
    const attempt = async (left: number) => {
      try {
        const turn = queue.current.then(() => (live ? saveRef.current(value) : undefined));
        queue.current = turn.catch(() => undefined);
        await turn;
        if (live) setStatus("saved");
      } catch {
        if (!live) return;
        if (left > 0) retry = setTimeout(() => void attempt(left - 1), 2000);
        else setStatus("error");
      }
    };
    const start = () => {
      clearTimeout(t);
      flush.current = null;
      void attempt(3);
    };
    const t = setTimeout(start, delay);
    flush.current = start;
    return () => {
      if (closing.current) return; // the editor closed: let the last save (and its retries) finish
      live = false;
      clearTimeout(t);
      clearTimeout(retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, delay]);

  return status;
}

export const statusText = (s: "idle" | "saving" | "saved" | "error") =>
  s === "saving" ? "Saving…" : s === "saved" ? "Saved" : s === "error" ? "Couldn’t save — check your connection" : "";
