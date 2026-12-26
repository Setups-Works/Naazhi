import { faFire, faHeart, faHeartPulse, faLocationDot, faMoon, faShoePrints } from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { Icon as FA } from "@/components/ui/Icon";
import { toneClass } from "../../../lib/tones";
import type { HealthCard, HealthMetric } from "../format";

const ICON: Record<HealthMetric, typeof faFire> = { steps: faShoePrints, sleep: faMoon, distance: faLocationDot, energy: faFire, heart: faHeart, resting: faHeartPulse };

/** One figure of the day: what it was, how that compares with usual, and the seven days of the strip with the picked one solid. Opens the figure's own page. */
export default function MetricCard({ card, day }: { card: HealthCard; day: string }) {
  return (
    <Link
      href={`/dashboard/health/${card.metric}?range=week`}
      className={`${toneClass(card.tone)} flex min-w-0 flex-col rounded-r3 border bg-paper p-4 transition-colors hover:bg-hover motion-reduce:transition-none max-[560px]:p-3.5`}
    >
      <span className="flex items-center gap-2 text-[13px] text-ink-3">
        {card.metric === "heart" ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small fixed picture
          <img src="/brand/health-heart.png" alt="" width={64} height={64} className="size-4 object-contain" />
        ) : (
          <FA icon={ICON[card.metric]} className="text-[13px] text-(--abf)" />
        )}
        <span className="truncate">{card.label}</span>
      </span>
      <strong className="mt-1.5 text-[clamp(19px,2.2vw,24px)] leading-tight font-semibold tracking-[-0.02em] tabular-nums">{card.value ?? "No data"}</strong>
      <span className="text-[12.5px] leading-snug text-ink-3">{card.note}</span>
      <span aria-hidden className="mt-auto flex h-11 items-end gap-1 pt-3">
        {card.points.map((p) => (
          <span
            key={p.day}
            className={`min-h-[3px] flex-1 rounded-[3px] ${p.share === null ? "bg-hover" : p.day === day ? "bg-(--abf)" : "bg-(--abl)"}`}
            style={{ height: `${Math.max((p.share ?? 0) * 100, 6)}%` }}
          />
        ))}
      </span>
    </Link>
  );
}
