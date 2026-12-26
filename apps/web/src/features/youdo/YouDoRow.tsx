"use client";
import Link from "next/link";
import { useState } from "react";
import { faBolt, faClock, faEllipsis, faEnvelope } from "@fortawesome/free-solid-svg-icons";
import { momentWords, readsLabel, RUN_STATUS_WORDS, youDoNext, youDoWhen, type YouDo } from "@untitled/logic/youdo";
import { Icon as FA } from "@/components/ui/Icon";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import Menu, { MenuItem, MenuSeparator } from "../../components/ui/Menu";
import { useYouDoRuns } from "./queries";
import { resultHref } from "./words";

function History({ id }: { id: string }) {
  const { data, isPending } = useYouDoRuns(id, true);
  if (isPending) return <p className="m-0 px-4 pb-3.5 text-[13.5px] text-ink-3">Loading…</p>;
  if (!data?.length) return <p className="m-0 px-4 pb-3.5 text-[13.5px] text-ink-3">It hasn’t run yet.</p>;
  return (
    <ul className="m-0 max-h-72 list-none overflow-y-auto border-t p-0 px-4 py-2">
      {data.map((r) => {
        const href = resultHref(r);
        return (
          <li key={r.id} className="flex items-baseline gap-3 py-1.5 text-[13.5px]">
            <span className="w-32 shrink-0 text-ink-3 max-[480px]:w-24">{momentWords(r.started_at)}</span>
            <span className="min-w-0 flex-1 text-ink-2">
              {r.status !== "done" && <b className="font-medium text-ink">{RUN_STATUS_WORDS[r.status]}. </b>}
              <span className="line-clamp-2 [overflow-wrap:anywhere]">{r.summary}</span>
            </span>
            {href && (
              <Link href={href} className="shrink-0 underline underline-offset-2">
                Open
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** One YouDo in the list: on or off, when it comes next, what it last said, and everything that can be done with it. */
export default function YouDoRow({ y, running, onToggle, onRun, onEdit, onDelete }: { y: YouDo; running: boolean; onToggle: (on: boolean) => void; onRun: () => void; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const last = y.last_run;
  const href = last && resultHref(last);
  return (
    <li>
      <div className="flex items-start gap-3 px-4 py-3.5 max-[600px]:flex-wrap">
        <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-ctl bg-hover text-[13px] text-ink-2">
          <FA icon={y.trigger === "email" ? faEnvelope : y.enabled ? faClock : faBolt} />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block text-[15px] font-semibold [overflow-wrap:anywhere]">{y.title}</b>
          <p className="m-0 mt-0.5 text-[14px] text-ink-2 [overflow-wrap:anywhere]">
            {youDoWhen(y)} · {youDoNext(y)}
          </p>
          {y.reads.length > 0 && <p className="m-0 mt-0.5 text-[13px] text-ink-3">Reads: {readsLabel(y.reads)}</p>}
          {y.problem ? (
            <p className="m-0 mt-1.5 text-[13.5px] text-critical">{y.problem}</p>
          ) : (
            last && (
              <div className="mt-1.5 text-[13.5px] text-ink-2">
                <p className="m-0 line-clamp-2 [overflow-wrap:anywhere]">
                  {last.status === "done" ? "" : `${RUN_STATUS_WORDS[last.status]}. `}
                  {last.summary}
                </p>
                {href && (
                  <Link href={href} className="mt-1 inline-block text-ink underline underline-offset-2">
                    Open the result
                  </Link>
                )}
              </div>
            )
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 max-[600px]:ml-11">
          <Button variant="outline" size="sm" disabled={running} onClick={onRun}>
            {running ? "Running…" : "Run now"}
          </Button>
          <Switch checked={y.enabled} onCheckedChange={onToggle} aria-label={`${y.title}: on`} />
          <Menu label={`More for ${y.title}`} trigger={<FA icon={faEllipsis} />} compact>
            <MenuItem onSelect={onEdit}>Change</MenuItem>
            <MenuItem onSelect={() => setOpen((o) => !o)}>{open ? "Hide history" : "History"}</MenuItem>
            <MenuSeparator />
            <MenuItem danger onSelect={onDelete}>
              Delete
            </MenuItem>
          </Menu>
        </div>
      </div>
      {open && <History id={y.id} />}
    </li>
  );
}
