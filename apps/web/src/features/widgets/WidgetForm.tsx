"use client";
import { useDeferredValue, useState } from "react";
import { faArrowUp, faPlus, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { CUSTOM_WIDGET_LIMITS as L, drawWidget, WIDGET_SIZES, newBlock, sourceDef, WIDGET_BUTTON_IDS, WIDGET_BUTTONS, WIDGET_SOURCE_IDS, WIDGET_TINT_LABELS, WIDGET_TINTS, type CustomWidgetInput, type WidgetBlock, type WidgetSizeName, type WidgetSource } from "@untitled/logic/customWidgets";
import { customWidgetSchema } from "@untitled/validation/customWidgets";
import JournalCalendar from "../../components/app/JournalCalendar";
import { dayText } from "../../components/app/chat/dayText";
import Modal from "../../components/ui/Modal";
import { Icon as FA } from "@/components/ui/Icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { isoDate } from "../../lib/dates";
import { useWidgetPreview } from "./queries";
import { useNow, WIDGET_WORDS } from "./useNow";
import WidgetCard from "./WidgetCard";

const SELECT = "h-10 w-full rounded-ctl border bg-raised px-3 text-[14.5px] text-ink outline-none focus-visible:border-line-3";
const LABEL = "mb-1 block text-[13px] text-ink-2";
const SMALL = "grid size-9 cursor-pointer place-items-center rounded-ctl text-[13px] text-ink-2 hover:bg-hover hover:text-ink disabled:opacity-40";

function BlockFields({ b, set }: { b: WidgetBlock; set: (change: Partial<WidgetBlock>) => void }) {
  const def = sourceDef(b.source);
  const today = isoDate();
  return (
    <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
      <label>
        <span className={LABEL}>Show</span>
        {/* Another source starts with its own choices; the number and the words carry over. */}
        <select className={SELECT} value={b.source} onChange={(e) => set(newBlock(e.target.value as WidgetSource, { count: b.count, match: b.match }))}>
          {WIDGET_SOURCE_IDS.map((id) => (
            <option key={id} value={id}>
              {sourceDef(id).label}
            </option>
          ))}
        </select>
      </label>
      {def.shows.length > 1 && (
        <label>
          <span className={LABEL}>Which</span>
          <select className={SELECT} value={b.show} onChange={(e) => set({ show: e.target.value })}>
            {def.shows.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {def.list && b.show !== "streak" && (
        <>
          <label>
            <span className={LABEL}>How many</span>
            <select className={SELECT} value={b.count} onChange={(e) => set({ count: Number(e.target.value) })}>
              {Array.from({ length: L.count }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={LABEL}>Only with these words</span>
            <Input value={b.match} maxLength={L.match} placeholder="Leave empty for all" onChange={(e) => set({ match: e.target.value })} />
          </label>
        </>
      )}
      {b.source === "countdown" && (
        <>
          <label>
            <span className={LABEL}>Counting down to</span>
            <Input value={b.text} maxLength={L.text} placeholder="Holiday" onChange={(e) => set({ text: e.target.value })} />
          </label>
          <div>
            <span className={LABEL}>Day</span>
            <span className="flex h-10 items-center [&_.jc-label]:text-[14.5px] [&_.jc-label]:font-medium [&_.jc-pop]:left-0 [&_.jc-pop]:w-[min(320px,calc(100vw-80px))] [&_.jc-pop]:[transform:none]">
              <JournalCalendar value={b.date ?? today} today={today} counts={{}} allowFuture label={b.date ? dayText(b.date) : "Pick a day"} onPick={(date) => set({ date })} />
            </span>
          </div>
        </>
      )}
      {b.source === "text" && (
        <label className="col-span-full">
          <span className={LABEL}>Words</span>
          <Input value={b.text} maxLength={L.text} placeholder="One thing at a time" onChange={(e) => set({ text: e.target.value })} />
        </label>
      )}
      {b.source === "buttons" && (
        <fieldset className="col-span-full m-0 flex flex-wrap gap-2 border-0 p-0">
          <legend className={LABEL}>Buttons</legend>
          {WIDGET_BUTTON_IDS.map((id) => (
            <label key={id} className="cursor-pointer rounded-pill border px-3.5 py-1.5 text-[14px] text-ink-2 hover:bg-hover has-checked:border-ink has-checked:text-ink has-focus-visible:outline-2">
              <input type="checkbox" className="sr-only" checked={b.buttons.includes(id)} onChange={(e) => set({ buttons: e.target.checked ? [...b.buttons, id] : b.buttons.filter((x) => x !== id) })} />
              {WIDGET_BUTTONS[id].label}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

/** Everything about one widget, beside a live picture of it. Nothing is kept until Save. */
export default function WidgetForm({ initial, editing, busy, error, onSave, onClose }: { initial: CustomWidgetInput; editing: boolean; busy: boolean; error: string; onSave: (w: CustomWidgetInput) => void; onClose: () => void }) {
  const [w, setW] = useState(initial);
  const [problem, setProblem] = useState("");
  const [size, setSize] = useState<WidgetSizeName>("medium");
  const now = useNow();
  const set = (change: Partial<CustomWidgetInput>) => setW((c) => ({ ...c, ...change }));
  const setBlock = (i: number, change: Partial<WidgetBlock>) => set({ blocks: w.blocks.map((b, j) => (j === i ? { ...b, ...change } : b)) });
  const checked = customWidgetSchema.safeParse(w);
  // The name and colour change on the picture at once; only the blocks need the server.
  const blocks = useDeferredValue(checked.success ? JSON.stringify(checked.data.blocks) : "");
  const { data: feed, isError, isFetching } = useWidgetPreview(blocks ? { title: "Preview", tint: "green", details: true, blocks: JSON.parse(blocks) as WidgetBlock[] } : null);

  return (
    <Modal label={editing ? "Change this widget" : "New widget"} onClose={onClose}>
      <form
        className="grid gap-5 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!checked.success) return setProblem(checked.error.issues[0]?.message ?? "Check the fields above.");
          setProblem("");
          onSave(checked.data);
        }}
      >
        <h2 className="m-0 text-[18px] font-semibold">{editing ? "Change this widget" : "New widget"}</h2>
        <div aria-live="polite" aria-busy={isFetching} style={{ width: WIDGET_SIZES[size].width }} className="mx-auto max-w-full">
          {feed ? (
            <WidgetCard picture size={size} face={drawWidget({ ...feed, title: w.title || "Widget", tint: w.tint, details: w.details }, now, WIDGET_WORDS)} />
          ) : (
            <p className="m-0 grid min-h-[158px] place-items-center rounded-r4 border border-dashed p-4 text-center text-[14px] text-ink-3">{isError ? "The preview could not be loaded. You can still save." : checked.success ? "Loading the preview…" : checked.error.issues[0]?.message}</p>
          )}
        </div>
        <div className="-mt-2 flex justify-center gap-1" role="radiogroup" aria-label="Size shown">
          {(Object.keys(WIDGET_SIZES) as WidgetSizeName[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={s === size} className="cursor-pointer rounded-ctl px-3 py-1.5 text-[13px] text-ink-2 hover:bg-hover aria-checked:bg-hover aria-checked:font-medium aria-checked:text-ink" onClick={() => setSize(s)}>
              {WIDGET_SIZES[s].label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="widget-title" className={LABEL}>
            Name
          </label>
          <Input id="widget-title" value={w.title} maxLength={L.title} placeholder="Next meetings" onChange={(e) => set({ title: e.target.value })} />
        </div>
        <fieldset className="m-0 border-0 p-0">
          <legend className={LABEL}>Colour</legend>
          <div className="flex flex-wrap gap-2">
            {WIDGET_TINTS.map((t) => (
              <label key={t} title={WIDGET_TINT_LABELS[t]} className={`at-${t} tint grid size-9 cursor-pointer place-items-center rounded-pill border has-checked:outline-2 has-checked:outline-offset-2 has-checked:outline-ink has-focus-visible:outline-2`}>
                <input type="radio" name="widget-tint" className="sr-only" aria-label={WIDGET_TINT_LABELS[t]} checked={w.tint === t} onChange={() => set({ tint: t })} />
              </label>
            ))}
          </div>
        </fieldset>

        {w.blocks.map((b, i) => (
          <section key={i} className="grid gap-3 rounded-r3 border p-3.5" aria-label={`Part ${i + 1}: ${sourceDef(b.source).label}`}>
            {w.blocks.length > 1 && (
              <header className="-my-1 flex items-center justify-between">
                <span className="text-[13px] text-ink-2">Part {i + 1}</span>
                <span className="flex">
                  <button type="button" className={SMALL} disabled={i === 0} aria-label={`Move part ${i + 1} up`} onClick={() => set({ blocks: w.blocks.map((x, j) => (j === i - 1 ? b : j === i ? w.blocks[i - 1]! : x)) })}>
                    <FA icon={faArrowUp} />
                  </button>
                  <button type="button" className={SMALL} aria-label={`Remove part ${i + 1}`} onClick={() => set({ blocks: w.blocks.filter((_, j) => j !== i) })}>
                    <FA icon={faTrashCan} />
                  </button>
                </span>
              </header>
            )}
            <BlockFields b={b} set={(change) => setBlock(i, change)} />
          </section>
        ))}
        {w.blocks.length < L.blocks && (
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => set({ blocks: [...w.blocks, newBlock(WIDGET_SOURCE_IDS.find((s) => !w.blocks.some((b) => b.source === s)) ?? "tasks")] })}>
            <FA icon={faPlus} /> Add another part
          </Button>
        )}
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block text-[14.5px]">Show details</span>
            <small className="block text-[12.5px] text-ink-3">The smaller second line: time, place or day</small>
          </span>
          <Switch checked={w.details} onCheckedChange={(details) => set({ details })} aria-label="Show details" />
        </label>

        {(problem || error) && (
          <p className="m-0 text-[13.5px] text-critical" role="alert">
            {problem || error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save" : "Add widget"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
