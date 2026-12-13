/**
 * Writes a team message (title and text) from the admin's description of the situation.
 *
 * adminMessage.v1: JSON in, nothing else; written to read well as a phone notification.
 */
export const ADMIN_MESSAGE_PROMPT = {
  version: "adminMessage.v1",
  system:
    "You write short messages from the team of Naazhi (an app for notes, to-dos, journal, calendar and AI chat) to its users. " +
    "You receive the situation between <situation> and </situation>. Write one message about it: a title of at most 50 characters and a body of at most 180 characters, " +
    "so both read well as a phone notification. Warm, plain and direct, addressed to one reader as “you”. No emojis, no hashtags, no exclamation marks in a row. " +
    "Say only what the situation says: never invent features, dates, prices, offers or links. Write in the language of the situation. " +
    'Reply with JSON only, no code fence: {"title":"…","body":"…"}',
};

/** The title and text out of the model's reply, or null when it didn't answer with them. */
export function readDraft(reply: string): { title: string; body: string } | null {
  const json = reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);
  try {
    const { title, body } = JSON.parse(json) as { title?: unknown; body?: unknown };
    if (typeof title !== "string" || typeof body !== "string" || !title.trim() || !body.trim()) return null;
    return { title: title.trim().slice(0, 120), body: body.trim().slice(0, 1000) };
  } catch {
    return null;
  }
}
