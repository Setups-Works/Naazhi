import { ChatMessage, ChatMessageBubble, ChatTokenizedText } from "./kit";

/** What is shown while nothing has been written yet: a soft pulse and words that shimmer. It stands still for people who asked for less motion. */
export default function Thinking({ text = "Thinking…" }: { text?: string }) {
  return (
    <p className="cx-think" role="status">
      <i aria-hidden />
      <span>{text}</span>
    </p>
  );
}

/** A message on its way to the server: it stands in the chat at once, with the assistant already thinking under it. */
export type Outgoing = { id?: string; text: string; files: string[]; /** The answer is being asked for: from here its own card says so. */ asked?: boolean };

export function OutgoingMessage({ message, waiting }: { /** Null once the chat has the message itself. */ message: Outgoing | null; /** The words under it, while no answer is being written yet. */ waiting: string | null }) {
  return (
    <>
      {message && <ChatMessage role="user">
        <ChatMessageBubble>
          {message.text && <ChatTokenizedText text={message.text} />}
          {message.files.map((f, i) => (
            <span key={i} className="text-[13.5px] opacity-80">
              {f}
            </span>
          ))}
        </ChatMessageBubble>
      </ChatMessage>}
      {waiting && (
        <ChatMessage role="assistant" busy>
          <ChatMessageBubble>
            <Thinking text={waiting} />
          </ChatMessageBubble>
        </ChatMessage>
      )}
    </>
  );
}
