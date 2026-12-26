"use client";
import { useEffect, useState } from "react";
import { isoDate } from "../../../lib/dates";
import { dayText } from "./dayText";

type Target = { id: string; title: string; hint: string };

/**
 * Which of the person's own items a change or delete draft means: one of a few, or (with `many`) a ticked list to untick from. The list
 * is read by the server as them; nothing about it went to the AI.
 */
export default function TargetPicker({ messageId, index, many, picked, onPick }: { messageId: string; index: number; many: boolean; picked: string[]; onPick: (ids: string[]) => void }) {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void fetch("/api/v1/ai/actions/targets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messageId, which: index, today: isoDate() }) })
      .then((r) => (r.ok ? (r.json() as Promise<{ targets: Target[] }>) : Promise.reject(new Error("no"))))
      .then((j) => {
        if (!live) return;
        setTargets(j.targets);
        if (many || j.targets.length === 1) onPick(j.targets.map((t) => t.id));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- looked up once per card
  }, [messageId, index]);
  if (failed) return <p className="mt-2 text-[13px] text-critical">Couldn’t look that up. Try again in a moment.</p>;
  if (!targets) return <p className="mt-2 text-[13px] text-fg-muted">Looking for it…</p>;
  if (!targets.length) return <p className="mt-2 text-[13px] text-fg-muted">I couldn’t find a match in your items. Say which one you mean and ask again.</p>;
  const all = picked.length === targets.length;
  return (
    <fieldset className="m-0 mt-2 flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className="mb-1 text-[12.5px] text-fg-muted">{many ? `${picked.length} of ${targets.length} selected` : targets.length === 1 ? "This one:" : "Which one?"}</legend>
      {many && targets.length > 1 && (
        <button type="button" className="mb-1 self-start rounded-ctl px-2 py-1 text-[13px] font-medium text-ink hover:bg-hover" onClick={() => onPick(all ? [] : targets.map((t) => t.id))}>
          {all ? "Select none" : "Select all"}
        </button>
      )}
      <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
        {targets.map((t) => {
          const on = picked.includes(t.id);
          return (
            <label key={t.id} className={`flex cursor-pointer items-start gap-2.5 rounded-r2 border p-2.5 text-[13.5px] ${on ? "border-ink bg-hover" : "border-line"}`}>
              <input
                type={many ? "checkbox" : "radio"}
                name={`target-${messageId}-${index}`}
                checked={on}
                onChange={() => onPick(!many ? [t.id] : on ? picked.filter((x) => x !== t.id) : [...picked, t.id])}
                className="mt-1 accent-ink"
              />
              <span className="min-w-0">
                <b className="block truncate font-medium">{t.title}</b>
                <small className="block truncate text-fg-muted">{t.hint.replace(/\d{4}-\d\d-\d\d/, dayText)}</small>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
