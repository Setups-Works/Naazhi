import type { WebStep } from "@untitled/validation/web-sources";
import { Icon as FA } from "@/components/ui/Icon";
import { faBookOpen, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";

const SHOWN = 4;

/** What the assistant is looking up right now, while its answer is on the way. */
export default function WebSteps({ steps, writing }: { steps: readonly WebStep[]; writing: boolean }) {
  if (!steps.length) return null;
  const pages = steps.filter((s) => "read" in s).length;
  // Once the answer is being written, the steps fold into one line so the text stands still.
  if (writing)
    return (
      <p className="m-0 mb-2 flex items-center gap-2 text-[13px] text-ink-3">
        <FA icon={faMagnifyingGlass} /> {pages ? `Read ${pages} ${pages === 1 ? "page" : "pages"}` : "Searched the web"}
      </p>
    );
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13.5px] text-ink-3" aria-label="Looking it up">
      {steps.slice(-SHOWN).map((s, i, all) => (
        <li key={steps.length - all.length + i} className={`flex min-w-0 items-center gap-2 ${i === all.length - 1 ? "animate-pulse text-ink-2 motion-reduce:animate-none" : ""}`}>
          <FA icon={"read" in s ? faBookOpen : faMagnifyingGlass} className="shrink-0" />
          <span className="truncate">{"read" in s ? `Reading ${s.read}` : `Searching for “${s.search}”`}</span>
        </li>
      ))}
    </ul>
  );
}
