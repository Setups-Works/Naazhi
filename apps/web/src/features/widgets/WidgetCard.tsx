"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import { fitWidget, showsHeading, WIDGET_SIZES, widgetSizeFor, type WidgetFace, type WidgetLine, type WidgetSizeName } from "@untitled/logic/customWidgets";
import { Icon as FA } from "@/components/ui/Icon";

function Opens({ line, children }: { line: WidgetLine; children: ReactNode }) {
  const cls = "min-w-0 flex-1 rounded-xs hover:underline hover:underline-offset-2";
  return line.web.startsWith("https://") ? (
    <a href={line.web} target="_blank" rel="noopener noreferrer" className={cls}>
      {children}
    </a>
  ) : (
    <Link href={line.web} className={cls}>
      {children}
    </Link>
  );
}

/** Two lines per item at most would shift the rest, so every part has the height WIDGET_PARTS says. */
const CLAMP = ["", "line-clamp-1", "line-clamp-2", "line-clamp-3", "line-clamp-4", "line-clamp-5", "line-clamp-6", "line-clamp-[7]", "line-clamp-[8]"];

/** One widget, drawn at a real phone size with only the rows that fit. To-dos can be ticked when `onTick` is given; a picture of one (the builder's) has no links. */
export default function WidgetCard({ face: whole, size = widgetSizeFor(whole), ticked = [], onTick, picture = false, linked = !picture, menu }: { face: WidgetFace; size?: WidgetSizeName; ticked?: readonly string[]; onTick?: (id: string, done: boolean) => void; picture?: boolean; /** False on the public site, where there is nothing of theirs to open. */ linked?: boolean; menu?: ReactNode }) {
  const face = fitWidget(whole, WIDGET_SIZES[size].room, size === "small");
  return (
    <section style={{ height: WIDGET_SIZES[size].height, maxWidth: WIDGET_SIZES[size].width + 60 }} className={`at-${face.tint} tint mx-auto flex w-full flex-col gap-1.5 overflow-hidden rounded-r4 border p-[15px] text-ink`} aria-label={`Widget: ${face.title}`}>
      <header className="flex h-[22px] shrink-0 items-center gap-2">
        <h3 className="m-0 min-w-0 flex-1 truncate text-[15px] font-semibold">{face.title}</h3>
        {face.more > 0 && <small className="text-[12px] text-ink-2">+{face.more}</small>}
        {menu}
      </header>
      {face.blocks.map((b, i) => (
        <div key={i} className="grid gap-1.5">
          {showsHeading(face, b) && <p className="m-0 h-4 truncate text-[12px] leading-4 font-medium text-ink-2">{b.heading}</p>}
          {b.lines.length === 0 && b.buttons.length === 0 && b.empty && <p className="m-0 truncate text-[14px] leading-5 text-ink-2">{b.empty}</p>}
          {b.buttons.length > 0 && (
            <p className="m-0 flex h-9 gap-1.5">
              {b.buttons.map((x) =>
                !linked ? (
                  <span key={x.label} className="grid min-w-0 flex-1 place-items-center truncate rounded-ctl border bg-raised px-1 text-[13px]">
                    {x.label}
                  </span>
                ) : (
                  <Link key={x.label} href={x.web} className="grid min-w-0 flex-1 place-items-center truncate rounded-ctl border bg-raised px-1 text-[13px] hover:bg-hover">
                    {x.label}
                  </Link>
                ),
              )}
            </p>
          )}
          {b.lines.length > 0 && (
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {b.lines.map((l) => {
                const done = l.task !== null && ticked.includes(l.task);
                const text = (
                  <>
                    <span className={`${l.big ? "block truncate font-serif text-[28px] leading-[34px] font-semibold" : `${CLAMP[l.wrap]} text-[14px] leading-5`} ${done ? "line-through opacity-60" : ""}`}>{l.title}</span>
                    {l.detail && <small className={`block truncate text-[12px] leading-4 ${l.late && !done ? "text-critical" : "text-ink-2"}`}>{l.detail}</small>}
                  </>
                );
                return (
                  <li key={l.id} className="flex items-start gap-1">
                    {l.task !== null &&
                      (onTick ? (
                        <button type="button" role="checkbox" aria-checked={done} aria-label={`Done: ${l.title}`} className="-my-2 -ml-2 grid size-9 shrink-0 cursor-pointer place-items-center" onClick={() => onTick(l.task!, !done)}>
                          <span className={`grid size-[18px] place-items-center rounded-pill border-[1.5px] border-ink-2 text-[10px] ${done ? "bg-ink text-raised" : ""}`}>{done && <FA icon={faCheck} />}</span>
                        </button>
                      ) : (
                        <span className={`mt-px mr-2 grid size-[18px] shrink-0 place-items-center rounded-pill border-[1.5px] border-ink-2 text-[11px] ${done ? "bg-ink text-raised" : ""}`} aria-hidden>
                          {done && <FA icon={faCheck} />}
                        </span>
                      ))}
                    {!linked ? <span className="min-w-0 flex-1">{text}</span> : <Opens line={l}>{text}</Opens>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}
