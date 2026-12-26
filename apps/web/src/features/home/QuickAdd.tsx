"use client";
import { useRouter } from "next/navigation";
import { forwardRef, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import { faArrowUp, faBookOpen, faListCheck, faWandMagicSparkles } from "@fortawesome/free-solid-svg-icons";
import { Icon as FA } from "@/components/ui/Icon";
import { useDraftText } from "../../hooks/useDraft";

export type QuickMode = "task" | "journal" | "ask";
export type QuickAddHandle = { open: (mode: QuickMode) => void };

const MODES = {
  task: { label: "To-do", icon: faListCheck, placeholder: "Add a to-do", submit: "Add to-do", max: 300 },
  journal: { label: "Journal", icon: faBookOpen, placeholder: "How is today going?", submit: "Save entry", max: 50000 },
  ask: { label: "Ask", icon: faWandMagicSparkles, placeholder: "Ask Naazhi anything", submit: "Ask Naazhi", max: 500 },
} as const;

/**
 * Home's one bar for everything: a to-do (for the day shown below it), a line in today's journal, or a question, which opens the chat with
 * it. Each keeps its own unsent draft; the journal's is shared with today's Journal page. `onTask` / `onJournal` are Home's own actions.
 */
const QuickAdd = forwardRef<QuickAddHandle, { today: string; /** The day a to-do is added to, in words ("Wednesday"); empty for today. */ forDay: string; onTask: (title: string) => void; onJournal: (body: string) => void; disabled?: boolean }>(
  function QuickAdd({ today, forDay, onTask, onJournal, disabled = false }, ref) {
    const router = useRouter();
    const input = useRef<HTMLInputElement>(null);
    const [mode, setMode] = useState<QuickMode>("task");
    const [status, setStatus] = useState("");
    const drafts = { task: useDraftText("home:task"), journal: useDraftText(`journal:${today}`), ask: useDraftText("home:ask") };
    const [text, setText] = drafts[mode];
    const m = MODES[mode];
    const placeholder = mode === "task" && forDay ? `Add a to-do for ${forDay}` : m.placeholder;

    const pick = (next: QuickMode) => {
      setMode(next);
      setStatus("");
      input.current?.focus();
    };
    useImperativeHandle(ref, () => ({ open: pick }));

    function submit(e: FormEvent) {
      e.preventDefault();
      const v = text.trim();
      if (!v || disabled) return;
      setText("");
      if (mode === "ask") return router.push(`/dashboard/chat?ask=${encodeURIComponent(v.slice(0, m.max))}`);
      if (mode === "task") onTask(v.slice(0, m.max));
      else onJournal(v);
      setStatus(mode === "journal" ? "Saved to today’s journal." : `Added to ${forDay || "today"}.`);
    }

    return (
      <div className="flex w-full flex-col">
        <div className="flex w-full items-center gap-2">
          <form
            onSubmit={submit}
            className="flex h-13 min-w-0 flex-1 items-center gap-1.5 rounded-r3 bg-raised pr-2 pl-2 shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow duration-(--control) ease-(--ease) focus-within:shadow-[inset_0_0_0_1px_var(--line-3)]"
          >
            <div role="radiogroup" aria-label="Add as" className="flex shrink-0 items-center gap-[3px] rounded-tab bg-hover p-[3px]">
              {(Object.keys(MODES) as QuickMode[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={k === mode}
                  onClick={() => pick(k)}
                  aria-label={MODES[k].label}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-tab px-2.5 text-[13px] font-medium text-fg-muted transition-colors duration-(--control) ease-(--ease) hover:text-fg aria-checked:bg-raised aria-checked:text-fg aria-checked:shadow-e1 max-[560px]:w-8 max-[560px]:justify-center max-[560px]:px-0"
                >
                  <FA icon={MODES[k].icon} className="text-[12px]" />
                  {/* On a phone the switch shows icons only, so the text field keeps its room. */}
                  <span className="max-[560px]:sr-only">{MODES[k].label}</span>
                </button>
              ))}
            </div>
            <label htmlFor="home-quick-add" className="sr-only">
              {placeholder}
            </label>
            <input
              id="home-quick-add"
              ref={input}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (status) setStatus("");
              }}
              placeholder={`${placeholder}…`}
              maxLength={m.max}
              autoComplete="off"
              className="h-full min-w-0 flex-1 appearance-none border-0 bg-transparent px-2 text-[14.5px] max-[700px]:text-[16px] text-fg shadow-none [font:inherit] outline-none placeholder:text-fg-faint"
            />
            <button
              type="submit"
              aria-label={m.submit}
              disabled={!text.trim() || disabled}
              className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-tab bg-fill-dark text-[12px] text-on-dark transition-opacity duration-(--control) ease-(--ease) disabled:cursor-default disabled:opacity-25"
            >
              <FA icon={faArrowUp} />
            </button>
          </form>
        </div>
        <p className="m-0 mt-1.5 px-1 text-[12.5px] text-fg-subtle empty:mt-0" role="status">
          {status}
        </p>
      </div>
    );
  },
);

export default QuickAdd;
