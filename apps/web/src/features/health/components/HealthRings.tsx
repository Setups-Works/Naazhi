import type { HealthRing } from "../format";
import { toneClass } from "../../../lib/tones";

const SIZE = 184;
const STROKE = 15;
const GAP = 6;

/** Steps outside, sleep inside, each toward its daily goal. The numbers beside the rings say the same, so the drawing is hidden from screen readers. */
export default function HealthRings({ rings }: { rings: HealthRing[] }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="size-[184px] shrink-0 -rotate-90">
      {rings.map((ring, i) => {
        const r = (SIZE - STROKE) / 2 - i * (STROKE + GAP);
        const c = 2 * Math.PI * r;
        const arc = { cx: SIZE / 2, cy: SIZE / 2, r, fill: "none", strokeWidth: STROKE };
        return (
          <g key={ring.metric} className={toneClass(ring.tone)}>
            <circle {...arc} className="stroke-hover" />
            {ring.fraction > 0 && (
              <circle {...arc} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ring.fraction)} className="stroke-(--abf) transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none" />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** One day of the week strip: the same two rings, small. */
export function MiniRings({ steps, sleep }: { steps: number; sleep: number }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden className="size-9 -rotate-90">
      {[
        { r: 15.5, f: steps, tone: "at-green" },
        { r: 10, f: sleep, tone: "at-violet" },
      ].map((x) => {
        const c = 2 * Math.PI * x.r;
        return (
          <g key={x.tone} className={x.tone} fill="none" strokeWidth={3.6}>
            <circle cx={18} cy={18} r={x.r} className="stroke-hover" />
            {x.f > 0 && <circle cx={18} cy={18} r={x.r} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - x.f)} className="stroke-(--abf)" />}
          </g>
        );
      })}
    </svg>
  );
}
