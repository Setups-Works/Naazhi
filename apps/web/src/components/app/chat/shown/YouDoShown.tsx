"use client";
import { useState } from "react";
import { faBolt } from "@fortawesome/free-solid-svg-icons";
import { youDoNext, youDoWhen } from "@untitled/logic/youdo";
import { Switch } from "@/components/ui/switch";
import { useYouDoActions, useYouDos } from "../../../../features/youdo/queries";
import { resultHref } from "../../../../features/youdo/words";
import ShownGroup, { ShownEmpty, ShownRow } from "./ShownGroup";

/** The person's YouDos in a chat: switch them on or off, run one now, and see how much of the month is left. */
export default function YouDoShown() {
  const { data, isPending, isError } = useYouDos();
  const [error, setError] = useState("");
  const { toggle, run } = useYouDoActions(setError);
  const u = data?.usage;
  return (
    <>
      <ShownGroup tone="amber" icon={faBolt} title="Your YouDos" openLabel="Open YouDo" openHref="/dashboard/settings/youdo" note={u ? `${u.running} of ${u.max_running} running · ${u.runs} of ${u.max_runs} runs this month` : undefined}>
        {isPending && <ShownEmpty>Loading…</ShownEmpty>}
        {isError && <ShownEmpty>Couldn’t load your YouDos.</ShownEmpty>}
        {data?.items.length === 0 && <ShownEmpty>None yet. Say what Naazhi should do, and when.</ShownEmpty>}
        {data?.items.map((y) => {
          const busy = run.isPending && run.variables === y.id;
          return (
            <ShownRow
              key={y.id}
              href={(y.last_run && resultHref(y.last_run)) ?? "/dashboard/settings/youdo"}
              label={`Open ${y.title}`}
              after={
                <span className="flex shrink-0 items-center gap-2 pr-3">
                  <button
                    type="button"
                    className="rounded-ctl px-2 py-1.5 text-[13px] text-ink-2 hover:bg-press hover:text-ink disabled:opacity-60"
                    disabled={busy}
                    aria-label={`Run ${y.title} now`}
                    onClick={() => {
                      setError("");
                      run.mutate(y.id);
                    }}
                  >
                    {busy ? "Running…" : "Run"}
                  </button>
                  <Switch
                    checked={y.enabled}
                    aria-label={`${y.title}: on`}
                    onCheckedChange={(on) => {
                      setError("");
                      toggle.mutate({ id: y.id, on });
                    }}
                  />
                </span>
              }
            >
              <span className="line-clamp-2 text-[14.5px] font-medium">{y.title}</span>
              <span className="text-[12px] text-fg-subtle">
                {youDoWhen(y)} · {youDoNext(y)}
              </span>
            </ShownRow>
          );
        })}
      </ShownGroup>
      {error && (
        <p className="mt-2 text-[13px] text-critical" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
