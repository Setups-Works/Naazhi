"use client";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { faCheck, faCodeBranch } from "@fortawesome/free-solid-svg-icons";
import { SAMPLE_CHAT, SAMPLE_HEALTH, SAMPLE_WIDGETS, SAMPLE_YOUDO, type WhatsNewScene } from "@untitled/logic/whatsNew";
import { Icon as FA } from "@/components/ui/Icon";
import { COMPOSIO_APP_IDS } from "../../lib/composio/apps";
import { googleConnectors, zohoConnectors } from "../../lib/connectors";
import { toneClass } from "../../lib/tones";
import HealthRings, { MiniRings } from "../health/components/HealthRings";
import WidgetCard from "../widgets/WidgetCard";

/*
 * Moving pictures of what is new, drawn from the app's real parts and shared by the card on Home and the public site. Each one is a few
 * steps that repeat. They run only while on screen, and stand still on the last step for people who want less motion.
 */
function useSteps(ref: RefObject<HTMLElement | null>, count: number, ms: number): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setInterval> | undefined;
    const run = (on: boolean) => {
      clearInterval(timer);
      if (reduce.matches || document.documentElement.dataset.motion === "reduce") return setStep(count - 1);
      if (on) timer = setInterval(() => setStep((s) => (s + 1) % count), ms);
    };
    const io = new IntersectionObserver(([e]) => run(!!e?.isIntersecting));
    io.observe(el);
    return () => {
      io.disconnect();
      clearInterval(timer);
    };
  }, [ref, count, ms]);
  return step;
}

const FADE = "transition-[opacity,transform] duration-500 ease-(--ease) motion-reduce:transition-none";
const shown = (on: boolean) => (on ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0");
const Bubble = ({ mine = false, className = "", children }: { mine?: boolean; className?: string; children: ReactNode }) => (
  <div className={`w-fit max-w-[88%] rounded-r3 px-3.5 py-2.5 text-[13.5px] leading-snug ${mine ? "ml-auto bg-fill-dark text-on-dark" : "border bg-surface text-fg"} ${className}`}>{children}</div>
);

function Widgets() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useSteps(ref, 4, 1300);
  const face = SAMPLE_WIDGETS[1]!.face;
  return (
    <div ref={ref} className="w-full max-w-[330px]">
      <WidgetCard picture size="medium" face={face} ticked={face.blocks[0]!.lines.slice(0, step).map((l) => l.id)} />
    </div>
  );
}

const TOOLS = [...googleConnectors(COMPOSIO_APP_IDS), ...zohoConnectors(["mail", "crm", "books", "desk"])];
function Apps() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useSteps(ref, 4, 1100);
  const ticked = [0, 1, 4].slice(0, step);
  return (
    <div ref={ref} className="flex max-w-[330px] flex-wrap justify-center gap-2">
      {TOOLS.map((t, i) => (
        <span key={t.id} className={`inline-flex h-9 items-center gap-1.5 rounded-pill border bg-surface px-3 text-[13px] text-fg transition-colors ${ticked.includes(i) ? "border-ink" : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={t.logo} alt="" width={15} height={15} className="object-contain" />
          {t.label}
          {ticked.includes(i) && <FA icon={faCheck} className="text-[10px]" />}
        </span>
      ))}
    </div>
  );
}

function Health() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useSteps(ref, 3, 1500);
  // The rings fill from empty: the drawing's own transition does the moving.
  const rings = SAMPLE_HEALTH.rings.map((r) => ({ ...r, fraction: step === 0 ? 0.02 : r.fraction }));
  return (
    <div ref={ref} className="grid justify-items-center gap-3">
      <div className="flex items-center gap-6">
        <div className="-m-6 scale-[0.72]">
          <HealthRings rings={rings} />
        </div>
        <div className="grid gap-2.5">
          {SAMPLE_HEALTH.rings.map((r) => (
            <div key={r.metric} className={toneClass(r.tone)}>
              <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-fg-muted">
                <span className="size-2 rounded-pill bg-(--abf)" />
                {r.label}
              </p>
              <p className="m-0 text-[22px] leading-tight font-semibold tracking-[-0.02em] text-fg">{r.value}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-1.5">
        {SAMPLE_HEALTH.strip.map((d) => (
          <MiniRings key={d.day} steps={d.steps} sleep={d.sleep} />
        ))}
      </div>
    </div>
  );
}

function YouDo() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useSteps(ref, 4, 1300);
  return (
    <div ref={ref} className="grid w-full max-w-[340px] gap-2">
      {SAMPLE_YOUDO.map((y, i) => (
        <div key={y.title} className="flex items-center gap-3 rounded-r3 border bg-surface px-3.5 py-2.5">
          <span className={`grid size-6 shrink-0 place-items-center rounded-pill border text-[11px] transition-colors duration-500 ${step > i ? "border-ink bg-ink text-raised" : "text-transparent"}`}>
            <FA icon={faCheck} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13.5px] font-medium text-fg">{y.title}</span>
            <span className="block truncate text-[12px] text-fg-muted">{step > i ? y.result : y.when}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function Thinking() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useSteps(ref, 4, 1500);
  const answered = step >= 2;
  return (
    <div ref={ref} className="grid w-full max-w-[360px] gap-2.5">
      <Bubble mine>{SAMPLE_CHAT.question}</Bubble>
      <div className="grid">
        <div className={`cx-think col-start-1 row-start-1 flex h-fit w-fit items-center gap-2.5 rounded-r3 border bg-surface px-3.5 py-2.5 text-[13.5px] ${FADE} ${shown(!answered)}`}>
          <i />
          <span>{SAMPLE_CHAT.thinking}</span>
        </div>
        <Bubble className={`col-start-1 row-start-1 ${FADE} ${shown(answered)}`}>{SAMPLE_CHAT.answer}</Bubble>
      </div>
    </div>
  );
}

function SubChat() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useSteps(ref, 4, 1500);
  return (
    <div ref={ref} className="grid w-full max-w-[360px] gap-2.5">
      <Bubble>{SAMPLE_CHAT.answer}</Bubble>
      <div className={`ml-5 grid gap-2 border-l-2 border-line-strong pl-4 ${FADE} ${shown(step >= 1)}`}>
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-fg-muted">
          <FA icon={faCodeBranch} className="text-[11px]" /> Sub chat
        </span>
        <Bubble mine>{SAMPLE_CHAT.branch}</Bubble>
        <Bubble className={`${FADE} ${shown(step >= 2)}`}>{SAMPLE_CHAT.branchAnswer}</Bubble>
      </div>
    </div>
  );
}

const SCENES: Record<WhatsNewScene, () => ReactNode> = { widgets: Widgets, apps: Apps, health: Health, youdo: YouDo, thinking: Thinking, subchat: SubChat };

/** The picture is decoration: the words beside it say the same. */
export default function Scene({ name, className = "" }: { name: WhatsNewScene; className?: string }) {
  const Picture = SCENES[name];
  return (
    <div aria-hidden inert className={`grid place-items-center overflow-hidden ${className}`}>
      <Picture />
    </div>
  );
}
