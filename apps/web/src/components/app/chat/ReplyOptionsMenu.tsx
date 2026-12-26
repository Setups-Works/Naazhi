"use client";
import { REPLY_MODES } from "@untitled/logic";
import { Icon as FA } from "@/components/ui/Icon";
import { faBolt, faCheck, faEarthAmericas, faLightbulb, faMagnifyingGlass, faSliders } from "@fortawesome/free-solid-svg-icons";
import { setReplyOptions, useReplyOptions } from "../../../features/ai/replyOptions";
import type { Provider } from "../../../lib/ai";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";
import { Switch } from "../../ui/switch";

const ICON = { quick: faBolt, think: faLightbulb, deep: faMagnifyingGlass } as const;

/** How the next answer is made: web search on or off, and quick, thought through or researched. Hidden for an AI that can't do either. */
export default function ReplyOptionsMenu({ provider }: { provider: Provider }) {
  const { web, mode } = useReplyOptions();
  const mayWeb = provider.can?.includes("web");
  const mayThink = provider.can?.includes("think");
  if (!mayWeb && !mayThink) return null;
  const chosen = REPLY_MODES.find((m) => m.id === mode)!;
  const special = mode !== "quick";
  const state = [mayThink ? chosen.label : "", mayWeb ? `web search ${web || mode === "deep" ? "on" : "off"}` : ""].filter(Boolean).join(", ");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`How to answer: ${state}`}
          title="How to answer"
          data-on={special}
          className="inline-flex h-[38px] min-w-[38px] items-center justify-center gap-2 rounded-pill px-2.5 text-[14px] text-fg-muted hover:bg-hover hover:text-fg data-[on=true]:bg-hover data-[on=true]:text-ink"
        >
          <FA icon={special ? ICON[mode] : web && mayWeb ? faEarthAmericas : faSliders} />
          {special && <span className="max-[430px]:sr-only">{chosen.label}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" collisionPadding={12} className="w-[min(320px,calc(100vw-24px))] p-2">
        {mayThink && (
          <ul className="m-0 list-none p-0" role="radiogroup" aria-label="How much work to put in">
            {REPLY_MODES.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={m.id === mode}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-r2 px-2.5 py-2 text-left hover:bg-hover"
                  onClick={() => setReplyOptions({ mode: m.id })}
                >
                  <FA icon={ICON[m.id]} className="w-4 shrink-0 text-[14px] text-ink-2" />
                  <span className="min-w-0 flex-1">
                    <b className="block text-[14.5px] font-medium">{m.label}</b>
                    <small className="block text-[13px] text-ink-3">{m.note}</small>
                  </span>
                  {m.id === mode && <FA icon={faCheck} className="shrink-0 text-[13px]" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        {mayWeb && (
          <label className="mt-1 flex cursor-pointer items-center gap-3 border-t px-2.5 pt-3 pb-1.5">
            <FA icon={faEarthAmericas} className="w-4 shrink-0 text-[14px] text-ink-2" />
            <span className="min-w-0 flex-1">
              <b className="block text-[14.5px] font-medium">Search the web</b>
              <small className="block text-[13px] text-ink-3">{mode === "deep" ? "Research always uses the web" : "When an answer needs it, with its sources"}</small>
            </span>
            <Switch checked={web || mode === "deep"} disabled={mode === "deep"} onCheckedChange={(on) => setReplyOptions({ web: on })} aria-label="Search the web" />
          </label>
        )}
      </PopoverContent>
    </Popover>
  );
}
