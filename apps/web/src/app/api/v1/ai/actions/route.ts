import { z } from "zod";
import { forbidden, json, sameOrigin, unauthorized } from "../../../../../server/http";
import { currentUser } from "../../../../../server/session";
import { ServiceError } from "../../../../../server/errors";
import { createChatItems } from "../../../../../server/services/ai/actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const body = z.object({
  messageId: z.string().uuid(),
  /** Which draft in the message (0-based), or "all" for every draft not created yet. */
  which: z.union([z.number().int().min(0).max(20), z.literal("all")]).default(0),
  /** For a change or delete draft: the item the person picked on the card (one of the targets the server listed for it). */
  targetId: z.string().uuid().optional(),
  /** The same for a change to several items at once. */
  targetIds: z.array(z.string().uuid()).max(100).optional(),
  /** Per draft (its position): the fields the person changed on the card before saving or sending it. */
  edits: z.record(z.string().regex(/^\d{1,2}$/), z.record(z.string().max(20), z.string().max(10_000))).optional(),
  /** Per list draft (its position in the message): the to-dos the person kept ticked. A list that isn't mentioned is created whole. */
  items: z.record(z.string().regex(/^\d{1,2}$/), z.array(z.number().int().min(0).max(99)).max(100)).optional(),
  /** Today on the person's own clock. */
  /** The clock a new automation follows ("Asia/Kolkata"). */
  timeZone: z.string().max(64).optional(),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** Creates items only after the signed-in user confirms the preview shown in chat. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  const user = await currentUser();
  if (!user) return unauthorized();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "That draft is invalid. Ask the assistant to prepare it again." }, 400);
  try {
    const created = await createChatItems(user.id, parsed.data.messageId, parsed.data.which, parsed.data);
    return created ? json({ created }, 201) : json({ error: "That draft is no longer available." }, 409);
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message }, e.status);
    // The name only: a message could quote what the person wrote.
    console.error("saving a chat draft failed", e instanceof Error ? e.name : "unknown error");
    return json({ error: "Couldn’t do that. Please try again." }, 500);
  }
}
