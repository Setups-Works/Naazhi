import type { ReactNode } from "react";

/** The top of every page in the app: the title with one quiet line under it, and the page's main action on the right. */
export default function PageHeader({ title, note, action }: { title: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mt-4 mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 max-[700px]:mt-1">
      <div className="min-w-0">
        <h1 className="m-0 font-serif text-[30px] leading-[1.15] font-semibold tracking-[-0.022em] text-balance">{title}</h1>
        {note && <p className="m-0 mt-1.5 max-w-[60ch] text-[15px] text-ink-3">{note}</p>}
      </div>
      {action && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}

/** Filter pills under a page's toolbar. One line that scrolls sideways on a phone. */
export function FilterPills<K extends string>({ label, options, value, onChange, children }: { label: string; options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
      <div role="group" aria-label={label} className="flex shrink-0 gap-1">
        {options.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className="h-8 shrink-0 cursor-pointer rounded-pill px-3 text-[13px] whitespace-nowrap text-ink-2 transition-colors duration-(--control) hover:bg-hover hover:text-ink aria-pressed:bg-ink aria-pressed:text-paper">
            {l}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

/** What a page says when it has nothing to show: a short line, one sentence of help and one button. */
export function EmptyPage({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
      <b className="text-[18px] font-semibold tracking-[-0.01em]">{title}</b>
      <p className="m-0 max-w-[44ch] text-[14.5px] text-ink-3">{text}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
