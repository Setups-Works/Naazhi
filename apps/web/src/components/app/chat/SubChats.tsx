"use client";
import { faArrowLeft, faCodeBranch } from "@fortawesome/free-solid-svg-icons";
import { Icon as FA } from "@/components/ui/Icon";
import type { Chat } from "../../../lib/workspace";
import { prettyTitle } from "../../../lib/chat";

const LINK = "inline-flex max-w-full items-center gap-2 rounded-pill border border-line px-3 py-1.5 text-[13px] text-fg-muted hover:bg-hover hover:text-ink";

/** At the top of a sub chat: the way back to the chat it came from. */
export function MainChatLink({ parent, onOpen }: { parent: Chat; onOpen: (id: string) => void }) {
  return (
    <div>
      <button type="button" className={LINK} onClick={() => onOpen(parent.id)}>
        <FA icon={faArrowLeft} />
        <span className="truncate">Sub chat of {prettyTitle(parent.title)}</span>
      </button>
    </div>
  );
}

/** Under an answer: the sub chats that started from it. */
export function SubChatLinks({ chats, onOpen }: { chats: Chat[]; onOpen: (id: string) => void }) {
  if (!chats.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Sub chats from this answer">
      {chats.map((c) => (
        <button key={c.id} type="button" className={LINK} onClick={() => onOpen(c.id)}>
          <FA icon={faCodeBranch} />
          <span className="truncate">{prettyTitle(c.title)}</span>
        </button>
      ))}
    </div>
  );
}
