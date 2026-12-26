"use client";
import { useRef, useState } from "react";
import { sourceHost, type WebSource } from "@untitled/validation/web-sources";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui/popover";

const TINTS = ["violet", "blue", "green", "amber", "clay", "mint", "gold", "sand"] as const;
/** Every site keeps its own tint, so the same one is easy to spot again. */
const tintOf = (host: string) => TINTS[[...host].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % TINTS.length];

/** The site's icon on its tint, or its first letter when it has none. The icon comes through our server, so the site never learns who reads the answer. */
function Mark({ host, className, icon }: { host: string; className: string; icon: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span aria-hidden className={`at-${tintOf(host)} tint relative grid shrink-0 place-items-center overflow-hidden rounded-pill font-semibold uppercase ${className}`}>
      {!loaded && host[0]}
      {icon && (
        // eslint-disable-next-line @next/next/no-img-element -- a small icon from our own route; nothing to optimise
        <img src={`/api/v1/site-icon?host=${encodeURIComponent(host)}`} alt="" className={`absolute inset-0 size-full bg-raised object-contain p-[18%] ${loaded ? "" : "opacity-0"}`} onLoad={() => setLoaded(true)} />
      )}
    </span>
  );
}

/** One page as a round mark. Its card opens on hover, on keyboard focus and on a click or tap, and stays while the pointer is on it. */
function Source({ source, n, icon }: { source: WebSource; n: number; icon: boolean }) {
  const [open, setOpen] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clicked = useRef(false);
  const host = sourceHost(source.url);
  const show = () => {
    clearTimeout(wait.current);
    setOpen(true);
  };
  const hide = () => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => {
      clicked.current = false;
      setOpen(false);
    }, 140);
  };
  // A finger has no hover: only the click counts there.
  const mouse = (act: () => void) => (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") act();
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) clicked.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Source ${n}: ${source.title}, ${host}`}
          className="cursor-pointer rounded-pill p-0.5 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-violet-fg motion-reduce:transition-none"
          onPointerEnter={mouse(show)}
          onPointerLeave={mouse(() => !clicked.current && hide())}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && show()}
          onBlur={(e) => !(e.relatedTarget as HTMLElement | null)?.closest("[data-source-card]") && hide()}
          onClick={(e) => {
            e.preventDefault(); // the card is already open from the hover: a click keeps it instead of closing it
            const keep = !clicked.current;
            clicked.current = keep;
            if (keep) show();
            else setOpen(false);
          }}
        >
          <Mark host={host} icon={icon} className="size-8 text-[13px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        data-source-card
        side="top"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-[min(280px,calc(100vw-24px))] p-0"
        onOpenAutoFocus={(e) => !clicked.current && e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerEnter={mouse(show)}
        onPointerLeave={mouse(() => !clicked.current && hide())}
      >
        <a href={source.url} target="_blank" rel="noopener noreferrer nofollow" className="flex flex-col gap-2.5 rounded-ctl p-3.5 text-ink no-underline hover:bg-hover focus-visible:outline-2 focus-visible:outline-violet-fg">
          <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-ink-3">
            <Mark host={host} icon={icon} className="size-5 text-[11px]" />
            <span className="min-w-0 flex-1 truncate">{host}</span>
            <span className="tabular-nums">{n}</span>
          </span>
          <span className="line-clamp-3 text-[14px] leading-snug font-medium">{source.title}</span>
          <span className="text-[13px] text-ink-2 underline underline-offset-2">Open page</span>
        </a>
      </PopoverContent>
    </Popover>
  );
}

/** The web pages behind an answer: a row of round marks, each with its card. Their numbers are the ones in the text. `icons` is off on public pages, whose visitors aren't signed in. */
export default function Sources({ sources, icons = true }: { sources: readonly WebSource[]; icons?: boolean }) {
  if (!sources.length) return null;
  return (
    <section className="mt-3 flex flex-wrap items-center gap-1" aria-label="Sources">
      {sources.map((s, i) => (
        <Source key={s.url} source={s} n={i + 1} icon={icons} />
      ))}
      <span className="ml-1.5 text-[13px] text-ink-3">
        {sources.length} {sources.length === 1 ? "source" : "sources"}
      </span>
    </section>
  );
}
