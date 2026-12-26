"use client";
import { useState } from "react";

/** The person's last message, open for changes. Sending it again replaces the answer it had. */
export default function EditMessage({ initial, busy, onCancel, onSend }: { initial: string; busy: boolean; onCancel: () => void; onSend: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const ready = !busy && text.trim().length > 0;
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSend(text.trim());
      }}
    >
      <textarea
        autoFocus
        aria-label="Edit your message"
        className="min-h-[84px] w-[min(520px,70vw)] resize-y rounded-ctl border bg-raised p-3 text-[15px] text-ink outline-none focus-visible:border-line-3"
        maxLength={10_000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (ready) onSend(text.trim());
          }
        }}
      />
      <span className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={!ready}>
          Send again
        </button>
      </span>
    </form>
  );
}
