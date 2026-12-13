"use client";
import { useState } from "react";
import type { Series } from "../../server/services/admin/analytics";

const nf = new Intl.NumberFormat("en-IN");
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const num = (n: number) => nf.format(n);
const short = (n: number) => (n >= 10_000 ? compact.format(n) : nf.format(n));

/** Fixed series colours (checked for colour-blind separation), so they don't move with the accent. */
const FILLS = ["bg-(--chart-1)", "bg-(--chart-2)", "bg-(--chart-3)"];

/** A round number at or above `n`, so the gridlines read cleanly. */
function niceMax(n: number): number {
  if (n <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(n));
  return [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].map((m) => m * step).find((v) => v >= n)!;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/**
 * One column per day, several series stacked (first at the bottom), with the period's headline figure, the last seven days against
 * the seven before, a tooltip per day (hover, or arrow keys) and the same numbers as a table. `legend` names the series in order.
 */
export function DayChart({ label, series, legend, headline = "total" }: { label: string; series: Series[]; legend?: string[]; headline?: "total" | "average" }) {
  const [at, setAt] = useState<number | null>(null);
  const days = series[0]?.length ?? 0;
  const totals = Array.from({ length: days }, (_, i) => sum(series.map((s) => s[i]?.n ?? 0)));
  const peak = Math.max(0, ...totals);
  const max = niceMax(peak);
  const total = sum(totals);
  const dateAt = (i: number) => series[0]?.[i]?.label ?? "";
  const week = sum(totals.slice(-7));
  const before = sum(totals.slice(-14, -7));
  const change = before ? Math.round(((week - before) / before) * 100) : null;
  const name = (k: number) => legend?.[k]?.split(" · ")[0] ?? "";
  const move = (step: number) => setAt((i) => Math.min(days - 1, Math.max(0, (i ?? days) + step)));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[30px] leading-none font-semibold tracking-[-0.025em] text-fg">{headline === "average" ? (days ? (total / days).toFixed(1) : "0") : short(total)}</span>
        <span className="text-[12.5px] text-fg-subtle">{headline === "average" ? "a day on average" : "in total"}</span>
        {change !== null && (
          <span className={`ml-auto rounded-pill bg-hover px-2.5 py-0.5 text-[12px] tabular-nums ${change > 0 ? "text-success" : change < 0 ? "text-critical" : "text-fg-muted"}`}>
            {change > 0 ? "▲" : change < 0 ? "▼" : "="} {Math.abs(change)}% <span className="text-fg-subtle">last 7 days</span>
          </span>
        )}
      </div>
      {legend && (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-fg-muted">
          {legend.map((l, i) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <i className={`size-2.5 rounded-xs ${FILLS[i]}`} /> {l}
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <div aria-hidden className="flex h-[150px] w-8 shrink-0 flex-col items-end justify-between text-[11px] leading-none text-fg-faint tabular-nums">
          <span>{short(max)}</span>
          <span>{short(max / 2)}</span>
          <span>0</span>
        </div>
        <div
          role="img"
          tabIndex={0}
          aria-label={`${label}: ${num(total)} in total, highest ${num(peak)} in a day. Use the arrow keys to read each day.`}
          onMouseLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            move(e.key === "ArrowLeft" ? -1 : 1);
          }}
          className="relative h-[150px] min-w-0 flex-1 rounded-xs"
        >
          <i className="absolute inset-x-0 top-0 h-px bg-line" />
          <i className="absolute inset-x-0 top-1/2 h-px bg-line" />
          <i className="absolute inset-x-0 bottom-0 h-px bg-line-2" />
          {total === 0 && <span className="absolute inset-0 grid place-items-center text-[12.5px] text-fg-faint">Nothing in this period yet.</span>}
          <div className="relative flex h-full items-end gap-[2px]">
            {totals.map((t, i) => (
              <div key={i} onMouseEnter={() => setAt(i)} className={`flex h-full min-w-0 flex-1 items-end justify-center ${at === i ? "bg-hover" : ""}`}>
                <div className="flex w-full max-w-6 flex-col-reverse gap-[2px] overflow-hidden rounded-t-xs" style={{ height: `${(t / max) * 100}%` }}>
                  {series.map((s, k) => {
                    const v = s[i]?.n ?? 0;
                    return v ? <i key={k} className={`block min-h-[2px] w-full ${FILLS[k] ?? FILLS[0]}`} style={{ flexGrow: v, flexBasis: 0 }} /> : null;
                  })}
                </div>
              </div>
            ))}
          </div>
          {at !== null && (
            <div
              role="status"
              className="pointer-events-none absolute -top-2 z-10 rounded-r2 bg-raised px-3 py-2 text-[12px] whitespace-nowrap shadow-e2"
              style={{ left: `${((at + 0.5) / days) * 100}%`, transform: `translate(-${((at + 0.5) / days) * 100}%, -100%)` }}
            >
              <div className="text-fg-subtle">{dateAt(at)}</div>
              <div className="font-semibold text-fg tabular-nums">{num(totals[at]!)}</div>
              {series.length > 1 &&
                series.map((s, k) => (
                  <div key={k} className="flex items-center gap-1.5 text-fg-muted tabular-nums">
                    <i className={`size-2 rounded-xs ${FILLS[k]}`} /> {name(k)} {num(s[at]?.n ?? 0)}
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
      <div className="mt-1.5 flex justify-between pl-10 text-[11.5px] text-fg-faint">
        <span>{dateAt(0)}</span>
        <span>{dateAt(Math.floor(days / 2))}</span>
        <span>{dateAt(days - 1)}</span>
      </div>
      <details className="mt-3 text-[12px] text-fg-subtle">
        <summary className="w-fit cursor-pointer">Highest day: {num(peak)} · Show numbers</summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr>
                <th className="py-1 font-semibold">Day</th>
                {series.map((_, k) => (
                  <th key={k} className="py-1 text-right font-semibold">{name(k) || "Count"}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: days }, (_, i) => days - 1 - i).map((i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-1">{dateAt(i)}</td>
                  {series.map((s, k) => (
                    <td key={k} className="py-1 text-right">{num(s[i]?.n ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
