"use client";

/** Suggested next messages under the answer that just arrived; one tap sends it. */
export default function FollowUps({ items, disabled, onPick }: { items: string[]; disabled: boolean; onPick: (text: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 py-1" role="group" aria-label="Suggested replies">
      {items.map((t) => (
        <button key={t} type="button" disabled={disabled} onClick={() => onPick(t)} className="rounded-pill border bg-raised px-3.5 py-2 text-left text-[14px] text-ink-2 hover:bg-hover hover:text-ink disabled:opacity-50">
          {t}
        </button>
      ))}
    </div>
  );
}
