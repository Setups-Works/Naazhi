import "server-only";
import { defaultProvider } from "../../providers/ai";
import { ServiceError } from "../../errors";
import { underRateLimit } from "./chat";
import { ADMIN_MESSAGE_PROMPT, readDraft } from "./prompts/adminMessage";

/** A draft of an admin's message, written with the app's own AI key. Nothing is sent or saved; the caller must check the person is an admin. */
export async function draftAdminMessage(userId: string, situation: string): Promise<{ title: string; body: string }> {
  const provider = defaultProvider();
  if (!provider) throw new ServiceError(400, "AI isn’t set up on this server.");
  if (!(await underRateLimit(userId))) throw new ServiceError(429, "Too many AI requests. Wait a moment and try again.");
  let reply = "";
  try {
    const chunks = provider.stream({
      messages: [
        { role: "system", content: ADMIN_MESSAGE_PROMPT.system },
        { role: "user", content: `<situation>\n${situation}\n</situation>` },
      ],
      temperature: 0.6,
    });
    for await (const c of chunks) if (c.type === "text") reply += c.text;
  } catch {
    throw new ServiceError(400, "The AI couldn’t write that. Try again.");
  }
  const draft = readDraft(reply);
  if (!draft) throw new ServiceError(400, "The AI couldn’t write that. Try describing it differently.");
  return draft;
}
