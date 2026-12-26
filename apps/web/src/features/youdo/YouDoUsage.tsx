import type { YouDoOverview } from "@untitled/logic/youdo";
import { Progress } from "@/components/ui/progress";

/** What is in use right now: how many run, and how many runs of this month are gone. */
export default function YouDoUsage({ usage }: { usage: YouDoOverview["usage"] }) {
  const resets = new Date(usage.resets_at).toLocaleDateString(undefined, { day: "numeric", month: "long" });
  return (
    <dl className="m-0 mt-5 grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
      {[
        { name: "Running", n: usage.running, max: usage.max_running, note: usage.running >= usage.max_running ? "Pause one to start another" : `Room for ${usage.max_running - usage.running} more` },
        { name: "Runs this month", n: usage.runs, max: usage.max_runs, note: `Starts again on ${resets}` },
      ].map((u) => (
        <div key={u.name} className="rounded-r3 border bg-raised p-4">
          <dt className="text-[13px] text-ink-2">{u.name}</dt>
          <dd className="m-0 mt-1">
            <span className="text-[20px] font-semibold tabular-nums">{u.n}</span> <span className="text-[14px] text-ink-3">of {u.max}</span>
            <Progress value={Math.min(100, (u.n / u.max) * 100)} className="my-2" aria-label={u.name} />
            <span className="text-[12.5px] text-ink-3">{u.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
