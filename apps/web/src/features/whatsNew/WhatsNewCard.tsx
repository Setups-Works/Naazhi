"use client";
import Link from "next/link";
import { useState } from "react";
import { faArrowLeft, faArrowRight, faWandMagicSparkles, faXmark } from "@fortawesome/free-solid-svg-icons";
import { WHATS_NEW } from "@untitled/logic/whatsNew";
import { Icon as FA } from "@/components/ui/Icon";
import { readPrefs } from "../../lib/prefs";
import Scene from "./Scenes";

const KEY = "naazhi_whats_new_closed";
function wanted(): boolean {
  try {
    return readPrefs().homeAnnouncements && window.localStorage.getItem(KEY) !== WHATS_NEW.id;
  } catch {
    return true;
  }
}

/** What is new, on Home (web, Mac and Windows): one line that opens into a few slides with a moving picture each. Closing it hides it until there is something newer; "Announcements on Home" switches it off. Rendered in the browser only, like the rest of Home. */
export default function WhatsNewCard() {
  const [open, setOpen] = useState(wanted);
  const [wide, setWide] = useState(false);
  const [at, setAt] = useState(0);
  if (!open) return null;
  const n = WHATS_NEW.slides.length;
  const s = WHATS_NEW.slides[at]!;
  const close = () => {
    try {
      window.localStorage.setItem(KEY, WHATS_NEW.id);
    } catch {
      /* storage unavailable: it is back next time */
    }
    setOpen(false);
  };
  if (!wide)
    return (
      <section aria-label="What’s new" className="flex items-center gap-1 rounded-r2 bg-hover pr-1.5">
        <button type="button" aria-expanded={false} onClick={() => setWide(true)} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-r2 px-3 text-left text-[13.5px] text-fg-muted hover:text-fg">
          <FA icon={faWandMagicSparkles} className="shrink-0 text-[12px]" />
          <span className="min-w-0 flex-1 truncate">
            <b className="font-medium text-fg">What’s new:</b> {s.title}, and {n - 1} more
          </span>
          <span className="shrink-0 font-medium text-fg">Take a look</span>
        </button>
        <button type="button" className="ne-btn" aria-label="Close what’s new" onClick={close}>
          <FA icon={faXmark} />
        </button>
      </section>
    );
  return (
    <section aria-label="What’s new" className="relative grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] overflow-hidden rounded-r3 border bg-raised max-[760px]:grid-cols-1">
      <div className="border-r bg-side max-[760px]:border-r-0 max-[760px]:border-b">
        <Scene key={s.scene} name={s.scene} className="h-[248px] p-4 max-[760px]:h-[232px]" />
      </div>
      <div className="flex min-w-0 flex-col p-5 max-[760px]:p-4">
        <p className="m-0 pr-9 text-[12.5px] font-medium text-fg-subtle">What’s new</p>
        <div aria-live="polite" className="mt-1.5 min-h-[104px]">
          <h2 className="m-0 font-serif text-[21px] leading-tight font-semibold tracking-[-0.02em] text-balance">{s.title}</h2>
          <p className="m-0 mt-2 text-[14px] leading-relaxed text-fg-muted">{s.body}</p>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3">
          <Link href={s.web} className="btn btn-primary btn-sm">
            {s.action}
          </Link>
          <a href="/changelog" target="_blank" rel="noopener" className="text-[13px] text-fg-muted underline underline-offset-2">
            Everything new
          </a>
          <span className="ml-auto flex items-center gap-1">
            <button type="button" className="ne-btn" aria-label="Previous" onClick={() => setAt((at + n - 1) % n)}>
              <FA icon={faArrowLeft} />
            </button>
            <span className="text-[12.5px] text-fg-subtle tabular-nums">
              {at + 1} of {n}
            </span>
            <button type="button" className="ne-btn" aria-label="Next" onClick={() => setAt((at + 1) % n)}>
              <FA icon={faArrowRight} />
            </button>
          </span>
        </div>
      </div>
      <button type="button" className="ne-btn absolute top-2.5 right-2.5" aria-label="Close what’s new" onClick={close}>
        <FA icon={faXmark} />
      </button>
    </section>
  );
}
