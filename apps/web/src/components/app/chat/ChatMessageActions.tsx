"use client";
import { useState } from "react";
import { useReadAloud } from "../../../features/ai/useReadAloud";
import { Icon as FA } from "@/components/ui/Icon";
import { faCheck, faCodeBranch, faCopy, faNoteSticky, faRotateRight, faStop, faVolumeHigh } from "@fortawesome/free-solid-svg-icons";

/** Small icon buttons under a reply: copy it, keep it as a note, go on from it in a sub chat, or (the latest one) have it written again. */
export default function ChatMessageActions({ text, onSaveNote, onRedo, onBranch }: { text: string; onSaveNote?: (text: string) => Promise<boolean>; onRedo?: () => void; onBranch?: () => void }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const aloud = useReadAloud(text);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }
  async function save() {
    if (await onSaveNote?.(text)) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  }

  return (
    <span className="cx-acts" role="group" aria-label="Reply actions">
      <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy reply"} title="Copy">
        <FA icon={copied ? faCheck : faCopy} />
      </button>
      {onSaveNote && (
      <button type="button" onClick={save} aria-label={saved ? "Saved to notes" : "Save to a note"} title={saved ? "Saved to Notes" : "Save to a note"}>
        <FA icon={saved ? faCheck : faNoteSticky} />
      </button>
      )}
      {aloud.can && (
        <button type="button" onClick={aloud.toggle} aria-label={aloud.speaking ? "Stop reading aloud" : "Read aloud"} title={aloud.speaking ? "Stop" : "Read aloud"}>
          <FA icon={aloud.speaking ? faStop : faVolumeHigh} />
        </button>
      )}
      {onRedo && (
        <button type="button" onClick={onRedo} aria-label="Write this answer again" title="Try again">
          <FA icon={faRotateRight} />
        </button>
      )}
      {onBranch && (
        <button type="button" onClick={onBranch} aria-label="Start a sub chat from here" title="Start a sub chat">
          <FA icon={faCodeBranch} />
        </button>
      )}
    </span>
  );
}
