"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { isoDate } from "../../../lib/dates";
import { toneClass } from "../../../lib/tones";
import { daysInRange, dayRange, HEALTH_SPAN, hasReading, healthOverview, metricsRecorded, rangeForDay, rangeMeta, SOURCE_LABEL, summarizeHealth, type HealthRange } from "../format";
import { useHealthDays } from "../queries";
import HealthActions from "./HealthActions";
import HealthRings, { MiniRings } from "./HealthRings";
import HealthSources from "./HealthSources";
import MetricCard from "./MetricCard";
import RangeFilter from "./RangeFilter";
import SetupCard from "./SetupCard";

const at = (iso: string) => new Date(`${iso}T12:00:00`);

/** One day of health: two goals as rings, the week to pick a day from, and a card for every figure. The phone app has the same page. */
export default function HealthApp() {
  const { days, isPending, isError } = useHealthDays(HEALTH_SPAN);
  // `?d=YYYY-MM-DD` (the link a health note carries) opens that day.
  const day = useSearchParams().get("d");
  const [range, setRange] = useState<HealthRange>(() => rangeForDay(day, isoDate()));
  const today = isoDate();
  const iso = rangeMeta(range, today).to;
  const daysWithData = useMemo(() => days.filter(hasReading).map((d) => d.day), [days]);
  const recorded = useMemo(() => metricsRecorded(summarizeHealth(daysInRange(days, range, today))), [days, range, today]);
  const view = useMemo(() => healthOverview(days, iso, today), [days, iso, today]);
  const latest = days[0];
  const synced = latest && new Date(latest.synced_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <div className="mx-auto w-full max-w-[1120px]">
      <header className="mb-[18px] flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] leading-tight font-semibold tracking-[-0.02em]">Health</h1>
          <p className="text-[14px] text-ink-3">{latest ? `Synced from ${SOURCE_LABEL[latest.source]}, ${synced}` : "Activity, sleep and heart rate from your phone"}</p>
        </div>
        {latest && <HealthActions range={range} />}
      </header>

      {isError ? (
        <p className="rounded-r3 border bg-paper p-4 text-[14px] text-critical" role="alert">
          Couldn’t load your health data. Please try again.
        </p>
      ) : isPending ? (
        <p className="p-6 text-[13px] text-ink-3">Loading health…</p>
      ) : !latest ? (
        <SetupCard />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
            <section aria-label="Goals" className="flex items-center gap-x-9 gap-y-5 rounded-r4 border bg-paper p-6 max-[560px]:flex-col max-[560px]:p-5">
              <HealthRings rings={view.rings} />
              <div className="flex min-w-0 flex-1 flex-col gap-4 max-[560px]:w-full">
                <dl className="m-0 grid gap-4 max-[560px]:grid-cols-2">
                  {view.rings.map((r) => (
                    <div key={r.metric} className={toneClass(r.tone)}>
                      <dt className="flex items-center gap-2 text-[13px] text-ink-3">
                        <span aria-hidden className="size-2.5 rounded-pill bg-(--abf)" />
                        {r.label}
                      </dt>
                      <dd className="m-0 text-[clamp(24px,3vw,32px)] leading-tight font-semibold tracking-[-0.03em] tabular-nums">{r.value ?? "No data"}</dd>
                      <dd className="m-0 text-[12.5px] text-ink-3">
                        {r.value ? `${Math.round(r.fraction * 100)}% of ` : "Goal "}
                        {r.goal}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="m-0 border-t pt-3 text-[14px] text-ink-2" aria-live="polite">
                  {view.insight}
                </p>
              </div>
            </section>
            <RangeFilter value={range} onChange={setRange} today={today} daysWithData={daysWithData} count={recorded} pills={false} />
          </div>

          <div role="group" aria-label="Days of the week" className="mt-4 grid grid-cols-7 rounded-r3 border bg-paper p-1.5">
            {view.strip.map((d) => (
              <button
                key={d.day}
                type="button"
                aria-pressed={d.day === iso}
                aria-label={`${at(d.day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}${d.recorded ? "" : ", nothing recorded"}`}
                onClick={() => setRange(d.day === today ? "today" : dayRange(d.day))}
                className="flex min-w-0 flex-col items-center gap-1.5 rounded-r2 py-2 text-[12px] text-ink-3 transition-colors hover:bg-hover aria-pressed:bg-hover aria-pressed:font-semibold aria-pressed:text-ink"
              >
                {at(d.day).toLocaleDateString(undefined, { weekday: "short" })}
                <MiniRings steps={d.steps} sleep={d.sleep} />
                <span className="tabular-nums">{at(d.day).getDate()}</span>
              </button>
            ))}
          </div>

          <section aria-label="Figures" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {view.cards.map((c) => (
              <MetricCard key={c.metric} card={c} day={iso} />
            ))}
          </section>

          <section className="mt-8" aria-label="Sources">
            <h2 className="m-0 mb-2 flex items-baseline gap-2 text-[15px] font-semibold">
              Sources <small className="text-[13px] font-normal text-ink-3">Connected from the phone app</small>
            </h2>
            <HealthSources days={days} />
          </section>
        </>
      )}
    </div>
  );
}
