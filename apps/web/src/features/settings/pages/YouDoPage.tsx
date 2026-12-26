"use client";
import Link from "next/link";
import { useState } from "react";
import { faArrowRight, faClock, faEnvelope, faPlus } from "@fortawesome/free-solid-svg-icons";
import { EMPTY_YOUDO, YOUDO_EXAMPLES, youDoWhen, type YouDoInput } from "@untitled/logic/youdo";
import { Icon as FA } from "@/components/ui/Icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "../../../components/ui/Confirm";
import { useYouDoActions, useYouDos } from "../../youdo/queries";
import YouDoForm from "../../youdo/YouDoForm";
import YouDoRow from "../../youdo/YouDoRow";
import YouDoUsage from "../../youdo/YouDoUsage";
import { SettingsEmpty, SettingsSection } from "../ui";

type Draft = { id?: string; input: YouDoInput };

/** YouDo: things Naazhi does on its own, at set times or when an email arrives. */
export default function YouDoPage() {
  const { data, isPending, isError, refetch } = useYouDos();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sentence, setSentence] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const { describe, save, toggle, remove, run } = useYouDoActions(setError);
  const { ask, dialog } = useConfirm();
  const start = (d: Draft) => {
    setError("");
    setNotice("");
    setDraft(d);
  };

  return (
    <>
      {dialog}
      {draft && (
        <YouDoForm
          key={draft.id ?? draft.input.title}
          initial={draft.input}
          editing={Boolean(draft.id)}
          mail={data?.mail ?? false}
          busy={save.isPending}
          error={error}
          onClose={() => setDraft(null)}
          onSave={(input) => {
            setError("");
            save.mutate(
              { id: draft.id, input },
              {
                onSuccess: (r) => {
                  setDraft(null);
                  setSentence("");
                  setNotice(r && !r.enabled ? "Saved, but paused: three are running already. Pause one to start it." : "");
                },
              },
            );
          }}
        />
      )}
      {data ? <YouDoUsage usage={data.usage} /> : <Skeleton className="mt-5 h-28 w-full" />}

      <form
        className="mt-5 flex items-center gap-2 rounded-r3 border bg-raised p-1.5 pl-4 max-[480px]:flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (sentence.trim().length < 3) return;
          setError("");
          describe.mutate(sentence.trim(), { onSuccess: (input) => start({ input }) });
        }}
      >
        <Input value={sentence} maxLength={1000} onChange={(e) => setSentence(e.target.value)} placeholder="Every Friday at 5pm, tell me what slipped this week" aria-label="Describe a YouDo" className="h-9 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none max-[480px]:basis-full" />
        <Button type="submit" disabled={describe.isPending || sentence.trim().length < 3}>
          {describe.isPending ? "Reading…" : "Continue"} <FA icon={faArrowRight} />
        </Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[13.5px] text-ink-3">Say what Naazhi should do and when. You’ll check the details before anything is set up.</p>
        <Button variant="outline" size="sm" onClick={() => start({ input: EMPTY_YOUDO })}>
          <FA icon={faPlus} /> Set up by hand
        </Button>
      </div>
      {error && !draft && (
        <p className="m-0 mt-3 text-[13.5px] text-critical" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="m-0 mt-3 text-[13.5px] text-ink-2" role="status">
          {notice}
        </p>
      )}

      <SettingsSection title="Your YouDos">
        {isPending ? (
          <SettingsEmpty>Loading…</SettingsEmpty>
        ) : isError ? (
          <div className="px-4 py-6 text-center text-[14px] text-ink-2">
            Couldn’t load your YouDos.{" "}
            <button type="button" className="underline underline-offset-2" onClick={() => void refetch()}>
              Try again
            </button>
          </div>
        ) : data.items.length === 0 ? (
          <SettingsEmpty title="Nothing set up yet">Describe one above, or start from an example.</SettingsEmpty>
        ) : (
          <ul className="m-0 list-none divide-y divide-line p-0">
            {data.items.map((y) => (
              <YouDoRow
                key={y.id}
                y={y}
                running={(run.isPending && run.variables === y.id) || y.last_run?.status === "running"}
                onToggle={(on) => {
                  setError("");
                  toggle.mutate({ id: y.id, on });
                }}
                onRun={() => {
                  setError("");
                  run.mutate(y.id);
                }}
                onEdit={() => start({ id: y.id, input: { title: y.title, instruction: y.instruction, trigger: y.trigger, repeat: y.repeat, weekday: y.weekday, month_day: y.month_day, time: y.time, mail_match: y.mail_match, reads: y.reads, deliver: y.deliver } })}
                onDelete={async () => {
                  if (await ask({ title: "Delete this YouDo?", body: <>“{y.title}” stops for good. What it already wrote stays in your chats and notes.</>, confirmLabel: "Delete", danger: true })) remove.mutate(y.id);
                }}
              />
            ))}
          </ul>
        )}
      </SettingsSection>

      <h2 className="m-0 mt-8 mb-2 text-[15px] font-semibold">Start from an example</h2>
      <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
        {YOUDO_EXAMPLES.map((x) => (
          <li key={x.draft.title}>
            <button type="button" className="flex h-full w-full cursor-pointer flex-col gap-1.5 rounded-r3 border border-line bg-raised p-4 text-left hover:bg-hover" onClick={() => start({ input: x.draft })}>
              <b className="text-[15.5px] font-semibold">{x.draft.title}</b>
              <span className="flex-1 text-[14px] text-ink-2">{x.body}</span>
              <span className="mt-2 flex items-center gap-2 text-[13px] text-ink-3">
                <FA icon={x.draft.trigger === "email" ? faEnvelope : faClock} className="shrink-0 text-[11px]" /> {x.draft.trigger === "email" ? "When an email arrives" : youDoWhen(x.draft)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-6 text-[14px] text-ink-2">
        Prefer to talk it through?{" "}
        <Link href={`/dashboard/chat?ask=${encodeURIComponent("Help me set up a YouDo. Ask me what it should do and when.")}`} className="underline underline-offset-2">
          Set one up in chat
        </Link>
      </p>
    </>
  );
}
