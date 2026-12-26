import { toneClass } from "../../../lib/tones";
import Phone from "../Phone";
import { R, Reveal } from "../Reveal";
import { Section, SectionHead } from "../ui";

const PANELS = [
  { shot: "research", alt: "An answer in the Naazhi app with three sources under it", tone: "violet", title: "It thinks before it answers.", text: "Quick for everyday questions, Think longer for harder ones, or Research to read several pages and write a report. The sources are a tap away." },
  { shot: "sub-chat", alt: "A sub chat in the Naazhi app, opened from an answer in another chat", tone: "amber", title: "Ask on the side.", text: "Start a sub chat from any answer to follow one point. It knows what was said so far, and the main chat stays as it was." },
] as const;

const TITLE = "m-0 font-serif text-[clamp(24px,2.4vw,32px)] leading-tight font-semibold tracking-[-0.025em] text-fg";

/** Thinking, sub chats and YouDo, each with a real screenshot of the app. */
export default function Thinking() {
  return (
    <Section id="thinking" tight>
      <SectionHead kicker="Chat" title="Think longer." quiet="Branch off." lead="Give a hard question more time, keep side questions out of the way, and hand over what repeats." />
      <Reveal stagger={0.1} className="mt-[clamp(28px,4vw,48px)] grid gap-4 lg:grid-cols-2">
        {PANELS.map((p) => (
          <R key={p.shot}>
            <article className={`${toneClass(p.tone)} tint flex h-full flex-col overflow-hidden rounded-r5 px-[clamp(20px,3vw,40px)] pt-[clamp(20px,3vw,40px)]`}>
              <h3 className={TITLE}>{p.title}</h3>
              <p className="m-0 mt-2 text-[16px] leading-relaxed text-fg-muted">{p.text}</p>
              <div className="mt-auto h-[clamp(360px,40vw,460px)] pt-8">
                <Phone src={`/mobile/${p.shot}.png`} alt={p.alt} className="mx-auto w-full max-w-[290px]" />
              </div>
            </article>
          </R>
        ))}
        <R className="lg:col-span-2">
          <article id="youdo" className={`${toneClass("green")} tint grid items-center gap-x-10 overflow-hidden rounded-r5 px-[clamp(20px,4vw,56px)] pt-[clamp(20px,3vw,40px)] lg:grid-cols-2`}>
            <div className="lg:pb-10">
              <h3 className={TITLE}>YouDo works while you don’t.</h3>
              <p className="m-0 mt-2 text-[16px] leading-relaxed text-fg-muted">Say what should happen and when, like “every Friday at 5pm, tell me what slipped this week”. YouDo runs it on time, or when a matching email arrives, and leaves the result in chat or a note.</p>
              <a href="/features/automations" className="mt-5 inline-block text-[15px] font-medium text-fg underline underline-offset-4">
                See what YouDo can do
              </a>
            </div>
            <div className="h-[clamp(340px,36vw,430px)] pt-8 lg:pt-0">
              <Phone src="/mobile/youdo.png" alt="YouDo in the Naazhi app: a box to describe an automation, and one already running every weekday at 8" className="mx-auto w-full max-w-[290px]" />
            </div>
          </article>
        </R>
      </Reveal>
    </Section>
  );
}
