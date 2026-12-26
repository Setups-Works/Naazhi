import { z } from "zod";
import { forbidden, json, sameOrigin, unauthorized } from "../../../../../server/http";
import { currentUser } from "../../../../../server/session";
import { startChatReply } from "../../../../../server/services/ai/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const body = z.object({
  chatId: z.string().uuid(),
  provider: z.string().regex(/^[a-z0-9_-]{1,40}(:[A-Za-z0-9._\/:-]{1,200})?$/),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** The caller can draw a card with many to-dos. Phone apps from before list drafts can't and would show nothing, so they don't get one. */
  lists: z.boolean().optional(),
  /** Write the latest answer again. The old one stays until the new one is complete. */
  redo: z.boolean().optional(),
  /** The caller can show suggested next messages. Without this they are not asked for. */
  followUps: z.boolean().optional(),
  /** Which cards the caller can draw (CHAT_CARDS in packages/validation). Older phone apps don't say. */
  cards: z.number().int().min(1).max(99).optional(),
  /** Web search is on in the composer. */
  web: z.boolean().optional(),
  mode: z.enum(["quick", "think", "deep"]).optional(),
});

/** Generates the assistant's reply to a chat and streams it back as plain text. All logic is in the AI service. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  const user = await currentUser();
  if (!user) return unauthorized();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return json({ error: "Bad request." }, 400);

  const r = await startChatReply({
    userId: user.id,
    chatId: p.data.chatId,
    providerId: p.data.provider,
    localDate: p.data.localDate,
    lists: p.data.lists === true,
    redo: p.data.redo === true,
    followUps: p.data.followUps === true,
    cards: p.data.cards,
    web: p.data.web === true,
    mode: p.data.mode,
    signal: req.signal,
  });
  if (!r.ok) return json({ error: r.error, code: r.code }, r.status);
  return new Response(r.stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
