"use client";
import { useState } from "react";
import Link from "next/link";
import { clockLabel, reminderTimes } from "@untitled/logic";
import { DAY_NAMES, REPEAT_LABELS, YOUDO_DAYS, YOUDO_LIMITS, YOUDO_READS, YOUDO_REPEATS, youDoWhen, type YouDoDay, type YouDoInput, type YouDoRead, type YouDoRepeat } from "@untitled/logic/youdo";
import { youDoInputSchema } from "@untitled/validation/youdo";
import Modal from "../../components/ui/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const SELECT = "h-10 w-full rounded-ctl border bg-raised px-3 text-[14.5px] text-ink outline-none focus-visible:border-line-3";
const LABEL = "mb-1 block text-[13px] text-ink-2";

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.id} className="cursor-pointer rounded-pill border px-3.5 py-1.5 text-[14px] text-ink-2 hover:bg-hover has-checked:border-ink has-checked:text-ink has-focus-visible:outline-2">
          <input type="radio" className="sr-only" name={label} checked={value === o.id} onChange={() => onChange(o.id)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Everything about one YouDo: what, when, what it may read and where the result goes. Nothing is set up until Save. */
export default function YouDoForm({ initial, editing, mail, busy, error, onSave, onClose }: { initial: YouDoInput; editing: boolean; mail: boolean; busy: boolean; error: string; onSave: (y: YouDoInput) => void; onClose: () => void }) {
  const [y, setY] = useState<YouDoInput>(initial);
  const [problem, setProblem] = useState("");
  const set = (change: Partial<YouDoInput>) => setY((c) => ({ ...c, ...change }));
  const reads = (id: YouDoRead, on: boolean) => set({ reads: on ? [...y.reads, id] : y.reads.filter((r) => r !== id) });
  const personal = y.reads.some((r) => r !== "web") || y.trigger === "email";

  function save() {
    const r = youDoInputSchema.safeParse(y);
    if (!r.success) return setProblem(r.error.issues[0]?.message ?? "Check the fields above.");
    setProblem("");
    onSave(r.data);
  }

  return (
    <Modal label={editing ? "Change this YouDo" : "New YouDo"} onClose={onClose}>
      <form
        className="grid gap-5 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2 className="m-0 text-[18px] font-semibold">{editing ? "Change this YouDo" : "New YouDo"}</h2>
        <div>
          <label htmlFor="youdo-title" className={LABEL}>
            Name
          </label>
          <Input id="youdo-title" value={y.title} maxLength={YOUDO_LIMITS.title} placeholder="Morning read" onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div>
          <label htmlFor="youdo-what" className={LABEL}>
            What should Naazhi do?
          </label>
          <Textarea id="youdo-what" className="min-h-28" value={y.instruction} maxLength={YOUDO_LIMITS.instruction} placeholder="Tell me what needs me today, starting with the one thing to do first." onChange={(e) => set({ instruction: e.target.value })} />
        </div>

        <div className="grid gap-3">
          <span className="text-[13px] text-ink-2">When?</span>
          <Choice
            label="When"
            value={y.trigger}
            options={[
              { id: "schedule", label: "At set times" },
              { id: "email", label: "When an email arrives" },
            ]}
            onChange={(trigger) => set({ trigger })}
          />
          {y.trigger === "schedule" ? (
            <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
              <label>
                <span className={LABEL}>Repeats</span>
                <select className={SELECT} value={y.repeat} onChange={(e) => set({ repeat: e.target.value as YouDoRepeat, weekday: y.weekday ?? "mon", month_day: y.month_day ?? 1 })}>
                  {YOUDO_REPEATS.map((r) => (
                    <option key={r} value={r}>
                      {REPEAT_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>
              {y.repeat === "weekly" && (
                <label>
                  <span className={LABEL}>Day</span>
                  <select className={SELECT} value={y.weekday ?? "mon"} onChange={(e) => set({ weekday: e.target.value as YouDoDay })}>
                    {YOUDO_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {DAY_NAMES[d]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {y.repeat === "monthly" && (
                <label>
                  <span className={LABEL}>Day of the month</span>
                  <select className={SELECT} value={y.month_day ?? 1} onChange={(e) => set({ month_day: Number(e.target.value) })}>
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                <span className={LABEL}>Time</span>
                <select className={SELECT} value={y.time} onChange={(e) => set({ time: e.target.value })}>
                  {reminderTimes(y.time).map((t) => (
                    <option key={t} value={t}>
                      {clockLabel(t)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <div>
              <label htmlFor="youdo-mail" className={LABEL}>
                Which email? Words to look for, or a Gmail search
              </label>
              <Input id="youdo-mail" value={y.mail_match} maxLength={100} placeholder="subject:invoice" onChange={(e) => set({ mail_match: e.target.value })} />
              {!mail && (
                <p className="m-0 mt-2 text-[13.5px] text-ink-2">
                  This needs Gmail.{" "}
                  <Link href="/dashboard/settings/google" className="underline underline-offset-2">
                    Connect Google
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>

        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] text-ink-2">What may it read?</legend>
          <ul className="m-0 grid list-none grid-cols-2 gap-x-4 p-0 max-[480px]:grid-cols-1">
            {YOUDO_READS.map((r) => {
              const forced = r.id === "mail" && y.trigger === "email";
              return (
                <li key={r.id}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-ctl px-2 py-2 hover:bg-hover">
                    <input type="checkbox" className="mt-1 accent-ink" disabled={forced} checked={forced || y.reads.includes(r.id)} onChange={(e) => reads(r.id, e.target.checked)} />
                    <span className="min-w-0">
                      <span className="block text-[14.5px]">{r.label}</span>
                      <small className="block text-[12.5px] text-ink-3">{r.note}</small>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {personal && <p className="m-0 mt-2 text-[13px] text-ink-3">What you tick is sent to the AI each time this runs, so it can write the result. Nothing else is.</p>}
        </fieldset>

        <div className="grid gap-2">
          <span className="text-[13px] text-ink-2">Where should the result go?</span>
          <Choice
            label="Result"
            value={y.deliver}
            options={[
              { id: "chat", label: "A chat you can reply in" },
              { id: "note", label: "A new note" },
            ]}
            onChange={(deliver) => set({ deliver })}
          />
        </div>

        {(problem || error) && (
          <p className="m-0 text-[13.5px] text-critical" role="alert">
            {problem || error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13.5px] text-ink-2">{youDoWhen(y)}</span>
          <span className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save" : "Set it up"}
            </Button>
          </span>
        </div>
      </form>
    </Modal>
  );
}
