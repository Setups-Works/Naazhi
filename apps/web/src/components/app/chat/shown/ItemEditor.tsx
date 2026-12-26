"use client";
import { useState } from "react";

/** Changing a note or journal entry right on its card in the chat. */
export default function ItemEditor({ label, title, body, onCancel, onSave }: { label: string; title?: string; body: string; onCancel: () => void; onSave: (next: { title: string; body: string }) => Promise<void> }) {
  const [name, setName] = useState(title ?? "");
  const [text, setText] = useState(body);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const empty = !name.trim() && !text.trim();
  return (
    <form
      className="grid gap-2 px-3 pb-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setFailed(false);
        try {
          await onSave({ title: name.trim(), body: text });
        } catch {
          setFailed(true);
          setBusy(false);
        }
      }}
    >
      {title !== undefined && (
        <input aria-label="Title" className="h-10 rounded-ctl border bg-raised px-3 text-[14.5px] font-medium text-ink outline-none focus-visible:border-line-3" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      )}
      <textarea
        autoFocus
        aria-label={label}
        className="max-h-96 min-h-36 resize-y rounded-ctl border bg-raised p-3 text-[14.5px] leading-relaxed text-ink outline-none focus-visible:border-line-3"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      {failed && (
        <p className="m-0 text-[13px] text-critical" role="alert">
          Couldn’t save that change. Your text is still here.
        </p>
      )}
      <span className="flex gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || empty}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          Cancel
        </button>
      </span>
    </form>
  );
}
