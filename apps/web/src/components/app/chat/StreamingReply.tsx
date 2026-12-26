"use client";
import { REPLY_MODES } from "@untitled/logic";
import { isPreparing } from "@untitled/validation";
import { parseChatActions } from "../../../lib/chat-actions";
import Markdown from "../Markdown";
import { ChatMessage, ChatMessageBubble } from "./kit";
import type { Writing } from "../../../features/ai/useReply";
import Thinking from "./Thinking";
import WebSteps from "./web/WebSteps";
import ShownItems from "./shown/ShownItems";

/**
 * The answer while it is being written. Cards that show the person's own items appear as soon as they are asked for; drafts only once the
 * answer is saved, so until then a line says that one is on its way.
 */
export default function StreamingReply({ writing: { text, steps, mode } }: { writing: Writing }) {
  const { body, shows } = parseChatActions(text);
  const preparing = isPreparing(text);
  return (
    <ChatMessage role="assistant" busy>
      <ChatMessageBubble>
        <WebSteps steps={steps} writing={!!text} />
        {body && <Markdown text={body} />}
        {shows.length > 0 && <ShownItems shows={shows} />}
        {!text && !steps.length && <Thinking text={REPLY_MODES.find((m) => m.id === mode)!.waiting} />}
        {preparing && <Thinking text={preparing === "draft" ? "Preparing a draft for you…" : "Getting that for you…"} />}
      </ChatMessageBubble>
    </ChatMessage>
  );
}
