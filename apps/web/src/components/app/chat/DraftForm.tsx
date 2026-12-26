"use client";
import { clockLabel, reminderTimes } from "@untitled/logic";
import { draftFields, type ChatAction } from "@untitled/validation";
import { isoDate } from "../../../lib/dates";
import JournalCalendar from "../JournalCalendar";
import { dayText } from "./dayText";

const BOX = "w-full rounded-ctl border bg-raised px-3 text-[14.5px] text-ink outline-none focus-visible:border-line-3";

/** The fields of a draft, open for changes on its card. Nothing is saved or sent from here: the card's own button does that. */
export default function DraftForm({ id, action, values, onChange }: { id: string; action: ChatAction; values: Record<string, string>; onChange: (next: Record<string, string>) => void }) {
  const today = isoDate();
  return (
    <div className="mt-3 grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
      {draftFields(action).map((f) => {
        const value = values[f.name] ?? f.value;
        const set = (v: string) => onChange({ ...values, [f.name]: v });
        const fid = `${id}-${f.name}`;
        const short = f.type === "date" || f.type === "time";
        return (
          <div key={f.name} className={`grid min-w-0 content-start gap-1 ${short ? "" : "col-span-full"}`}>
            {f.type === "date" ? (
              <span className="text-[12.5px] text-fg-muted">{f.label}</span>
            ) : (
              <label htmlFor={fid} className="text-[12.5px] text-fg-muted">
                {f.label}
              </label>
            )}
            {f.type === "area" ? (
              <textarea id={fid} className={`${BOX} max-h-96 min-h-32 resize-y py-2.5 leading-relaxed`} maxLength={10_000} value={value} onChange={(e) => set(e.target.value)} />
            ) : f.type === "time" ? (
              <select id={fid} className={`${BOX} h-10`} value={value} onChange={(e) => set(e.target.value)}>
                <option value="">No time</option>
                {reminderTimes(value || null).map((t) => (
                  <option key={t} value={t}>
                    {clockLabel(t)}
                  </option>
                ))}
              </select>
            ) : f.type === "date" ? (
              <span className="flex h-10 items-center gap-2 [&_.jc-label]:text-[14.5px] [&_.jc-label]:font-medium [&_.jc-pop]:left-0 [&_.jc-pop]:w-[min(340px,calc(100vw-100px))] [&_.jc-pop]:[transform:none]">
                <JournalCalendar value={value || today} today={today} counts={{}} onPick={set} label={value ? dayText(value) : "No date"} allowFuture={action.kind !== "journal"} />
                {value && !f.required && (
                  <button type="button" className="rounded-ctl px-2 py-1 text-[13px] text-fg-muted hover:bg-hover hover:text-ink" onClick={() => set("")}>
                    Clear
                  </button>
                )}
              </span>
            ) : (
              <input id={fid} type={f.type === "email" ? "email" : "text"} className={`${BOX} h-10`} autoComplete="off" maxLength={320} placeholder={f.type === "email" ? "name@example.com" : undefined} value={value} onChange={(e) => set(e.target.value)} />
            )}
          </div>
        );
      })}
    </div>
  );
}
