"use client";
import { useState } from "react";
import { faCircleCheck, faMobileScreen, faPlug } from "@fortawesome/free-solid-svg-icons";
import { SAMPLE_WIDGETS } from "@untitled/logic/whatsNew";
import WidgetCard from "../../../features/widgets/WidgetCard";
import { toneClass } from "../../../lib/tones";
import Phone from "../Phone";
import { R, Reveal } from "../Reveal";
import { IconBadge, Section, SectionHead } from "../ui";

const POINTS = [
  { icon: faMobileScreen, title: "On your home screen", text: "Small, medium or large, with the Android app today and the iPhone app when it arrives. The same widgets are in Workspace on the web." },
  { icon: faCircleCheck, title: "Use it without opening the app", text: "Tick a to-do, move it to tomorrow, or turn the page to see the rest." },
  { icon: faPlug, title: "From everything you keep", text: "Calendar, to-dos, notes, journal, chats and health, with Google and Zoho when you connect them." },
];

/** Widgets made from a sentence. The phone is a real screenshot; the small widget is the app's own component with sample content, so a visitor can pick a sentence and tick what is on it. */
export default function Widgets() {
  const [at, setAt] = useState(2);
  const [ticked, setTicked] = useState<string[]>([]);
  const { face } = SAMPLE_WIDGETS[at]!;
  const tick = (id: string, done: boolean) => setTicked((t) => (done ? [...t, id] : t.filter((x) => x !== id)));
  return (
    <Section id="widgets" tight>
      <SectionHead kicker="Widgets" title="Say it once," quiet="see it all day." lead="Describe what you want to keep an eye on. Naazhi makes the widget, and you change anything you like." />
      <Reveal className="mt-[clamp(28px,4vw,48px)]">
        <div className={`${toneClass(face.tint)} tint grid items-center gap-[clamp(24px,4vw,56px)] rounded-r5 p-[clamp(20px,4vw,56px)] transition-colors duration-700 lg:grid-cols-[0.9fr_1.1fr]`}>
          <div>
            <p id="widget-asks" className="m-0 text-[14px] text-fg-muted">
              Try a sentence
            </p>
            <div role="radiogroup" aria-labelledby="widget-asks" className="mt-3 flex flex-col items-start gap-2.5">
              {SAMPLE_WIDGETS.map((w, i) => (
                <button key={w.ask} type="button" role="radio" aria-checked={i === at} onClick={() => setAt(i)} className="cursor-pointer rounded-r4 bg-surface px-5 py-3 text-left text-[16px] text-fg ring-1 ring-line transition-colors hover:bg-surface-muted aria-checked:bg-fill-dark aria-checked:text-on-dark">
                  {w.ask}
                </button>
              ))}
            </div>
            <div className="mt-6 flex min-h-[190px] w-full max-w-[329px] items-center [&_section]:bg-surface">
              <WidgetCard linked={false} face={face} ticked={ticked} onTick={tick} />
            </div>
          </div>
          <Phone src="/mobile/widgets.png" alt="An iPhone home screen with a Naazhi widget: the next meeting and two to-dos, with buttons to tick them or move them to tomorrow" className="mx-auto w-full max-w-[300px]" />
        </div>
      </Reveal>
      <Reveal stagger={0.08} className="mt-8 grid gap-6 sm:grid-cols-3">
        {POINTS.map((p) => (
          <R key={p.title}>
            <IconBadge icon={p.icon} />
            <h3 className="m-0 mt-3 text-[17px] font-medium">{p.title}</h3>
            <p className="m-0 mt-1 text-[15px] leading-relaxed text-fg-muted">{p.text}</p>
          </R>
        ))}
      </Reveal>
    </Section>
  );
}
