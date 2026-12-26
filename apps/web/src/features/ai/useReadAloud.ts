"use client";
import { speakable } from "@untitled/logic/markdown";
import { useEffect, useState, useSyncExternalStore } from "react";

const none = () => () => {};

/** Reads an answer aloud with the voice built into the browser or computer: nothing is sent anywhere, and pressing again stops it. */
export function useReadAloud(text: string) {
  const [speaking, setSpeaking] = useState(false);
  const can = useSyncExternalStore(none, () => "speechSynthesis" in window, () => false);
  useEffect(() => {
    if (!speaking) return;
    return () => window.speechSynthesis.cancel();
  }, [speaking]);

  function toggle() {
    const synth = window.speechSynthesis;
    if (speaking) return setSpeaking(false);
    synth.cancel(); // another answer may still be read
    // Browsers stop in the middle of a very long utterance, so each line is one of its own.
    const parts = speakable(text).split(/\n+/).flatMap((l) => l.match(/.{1,220}(?:[.!?…]\s|$)|.{1,220}(?:\s|$)/g) ?? []).filter((p) => p.trim());
    if (!parts.length) return;
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.trim());
      u.onerror = () => setSpeaking(false);
      if (i === parts.length - 1) u.onend = () => setSpeaking(false);
      synth.speak(u);
    });
    setSpeaking(true);
  }
  return { can, speaking, toggle };
}
