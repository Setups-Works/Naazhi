import { z } from "zod";
import { handler } from "../../../../../../server/api/handler";
import { copyChat } from "../../../../../../server/services/chats/copyChat.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const body = z.object({ upTo: z.uuid().optional() });

/** Copies a chat with its files. With `upTo` (a message id) the copy is a sub chat that ends with that message. */
export const POST = handler({ write: true, body }, ({ userId, params, body: input }) => copyChat(userId, params.id, input.upTo));
