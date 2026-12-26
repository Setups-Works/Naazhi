"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { faArrowRight, faEllipsis, faMobileScreen, faPlus } from "@fortawesome/free-solid-svg-icons";
import { CUSTOM_WIDGET_LIMITS, drawWidget, widgetSizeFor, EMPTY_WIDGET, WIDGET_EXAMPLES, widgetSays, type CustomWidgetInput, type WidgetFeed } from "@untitled/logic/customWidgets";
import { Icon as FA } from "@/components/ui/Icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "../../components/ui/Confirm";
import Menu, { MenuItem } from "../../components/ui/Menu";
import { useAiProviders } from "../ai/useAiProviders";
import { useWidgetActions, useWidgets } from "./queries";
import { useNow, WIDGET_WORDS } from "./useNow";
import WidgetCard from "./WidgetCard";
import WidgetForm from "./WidgetForm";

type Draft = { id?: string; input: CustomWidgetInput };

/** What was saved, without the items the server read for it. */
const inputOf = (w: WidgetFeed): CustomWidgetInput => ({ title: w.title, tint: w.tint, details: w.details, blocks: w.blocks.map(({ rows: _r, problem: _p, ...b }) => b) });

/** The first message of the chat that makes the widget. "Widget" is in it, which is what tells the assistant what is wanted. */
const askFor = (s: string) => (/\bwidgets?\b/i.test(s) ? s : `Make me a widget: ${s}`);

/** The Workspace page: a person's own widgets, live. The same ones can be put on the phone's home screen. */
export default function WidgetsBoard() {
  const { data, isPending, isError, refetch } = useWidgets();
  const [error, setError] = useState("");
  const [sentence, setSentence] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const { describe, save, remove, tick } = useWidgetActions(setError);
  const { ask, dialog } = useConfirm();
  const now = useNow();
  const router = useRouter();
  const { provider } = useAiProviders();
  const full = (data?.length ?? 0) >= CUSTOM_WIDGET_LIMITS.total;
  const start = (d: Draft) => {
    setError("");
    setDraft(d);
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] pb-16">
      {dialog}
      {draft && (
        <WidgetForm
          key={draft.id ?? draft.input.title}
          initial={draft.input}
          editing={Boolean(draft.id)}
          busy={save.isPending}
          error={error}
          onClose={() => setDraft(null)}
          onSave={(input) => {
            setError("");
            save.mutate(
              { id: draft.id, input },
              {
                onSuccess: () => {
                  setDraft(null);
                  setSentence("");
                },
              },
            );
          }}
        />
      )}
      <header className="pt-6">
        <h1 className="m-0 font-serif text-[clamp(28px,3vw,38px)] leading-[1.06] font-semibold tracking-[-0.03em]">Your widgets</h1>
        <p className="m-0 mt-2 max-w-[560px] text-[15px] text-ink-2">Say what you want to keep an eye on. Your widgets show here, and on your phone’s home screen.</p>
      </header>

      <form
        className="mt-5 flex items-center gap-2 rounded-r3 border bg-raised p-1.5 pl-4 max-[480px]:flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (sentence.trim().length < 3) return;
          setError("");
          // Made in chat, where it can be talked over. Without an AI the sentence is read by its plain words, into the form.
          if (provider !== "none") return router.push(`/dashboard/chat?ask=${encodeURIComponent(askFor(sentence.trim()))}`);
          describe.mutate(sentence.trim(), { onSuccess: (input) => start({ input }) });
        }}
      >
        <Input value={sentence} maxLength={CUSTOM_WIDGET_LIMITS.describe} onChange={(e) => setSentence(e.target.value)} placeholder="My next 2 meetings and what’s due today" aria-label="Describe a widget" className="h-9 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none max-[480px]:basis-full" />
        <Button type="submit" disabled={describe.isPending || full || sentence.trim().length < 3}>
          {describe.isPending ? "Reading…" : "Create"} <FA icon={faArrowRight} />
        </Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[13.5px] text-ink-3">{full ? `You have ${CUSTOM_WIDGET_LIMITS.total} widgets, the most you can keep. Delete one to add another.` : "Opens in chat. You’ll see it first, and can change everything before it is added."}</p>
        <Button variant="outline" size="sm" disabled={full} onClick={() => start({ input: EMPTY_WIDGET })}>
          <FA icon={faPlus} /> Build it yourself
        </Button>
      </div>
      {error && !draft && (
        <p className="m-0 mt-3 text-[13.5px] text-critical" role="alert">
          {error}
        </p>
      )}

      {isPending ? (
        <div className="mt-6 grid grid-cols-3 gap-4 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1" aria-label="Loading your widgets">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : isError ? (
        <p className="m-0 mt-8 text-center text-[14.5px] text-ink-2">
          Couldn’t load your widgets.{" "}
          <button type="button" className="underline underline-offset-2" onClick={() => void refetch()}>
            Try again
          </button>
        </p>
      ) : data.length > 0 ? (
        <ul className="m-0 mt-6 grid list-none grid-flow-dense auto-rows-[155px] grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4 p-0">
          {data.map((w) => (
            <li key={w.id} className={widgetSizeFor(drawWidget(w, now, WIDGET_WORDS)) === "large" ? "row-span-2" : ""}>
              <WidgetCard
                face={drawWidget(w, now, WIDGET_WORDS)}
                ticked={ticked}
                onTick={(id, done) => {
                  setError("");
                  const back = () => setTicked((t) => (done ? t.filter((x) => x !== id) : [...t, id]));
                  setTicked((t) => (done ? [...t, id] : t.filter((x) => x !== id)));
                  tick.mutate({ id, done }, { onError: back });
                }}
                menu={
                  <Menu label={`Options for ${w.title}`} trigger={<FA icon={faEllipsis} />}>
                    <MenuItem onSelect={() => start({ id: w.id, input: inputOf(w) })}>
                      Change
                    </MenuItem>
                    <MenuItem
                      danger
                      onSelect={async () => {
                        if (await ask({ title: "Delete this widget?", body: <>“{w.title}” also leaves your phone’s home screen. What it shows stays where it is.</>, confirmLabel: "Delete", danger: true })) remove.mutate(w.id);
                      }}
                    >
                      Delete
                    </MenuItem>
                  </Menu>
                }
              />
            </li>
          ))}
        </ul>
      ) : null}

      {data && data.length > 0 && (
        <p className="m-0 mt-5 flex items-start gap-2 text-[13.5px] text-ink-2">
          <FA icon={faMobileScreen} className="mt-0.5 shrink-0" />
          <span>
            To put one on your phone, open Workspace in the Naazhi app.{" "}
            <Link href="/dashboard/settings/apps" className="underline underline-offset-2">
              Get the app
            </Link>
          </span>
        </p>
      )}

      {!full && (
        <>
          <h2 className="m-0 mt-9 mb-2 text-[15px] font-semibold">Start from an example</h2>
          <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
            {WIDGET_EXAMPLES.map((x) => (
              <li key={x.draft.title}>
                <button type="button" className="flex h-full w-full cursor-pointer flex-col gap-1.5 rounded-r3 border border-line bg-raised p-4 text-left hover:bg-hover" onClick={() => start({ input: x.draft })}>
                  <b className="text-[15.5px] font-semibold">{x.draft.title}</b>
                  <span className="flex-1 text-[14px] text-ink-2">{x.body}</span>
                  <span className="mt-1 text-[12.5px] text-ink-3">{widgetSays(x.draft)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="m-0 mt-6 text-[14px] text-ink-2">
        Prefer to talk it through?{" "}
        <Link href={`/dashboard/chat?ask=${encodeURIComponent("Help me make a widget. Ask me what I want to keep an eye on.")}`} className="underline underline-offset-2">
          Make one in chat
        </Link>
      </p>
    </div>
  );
}
