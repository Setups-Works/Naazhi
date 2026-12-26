import { youDoDescribeSchema } from "@untitled/validation/youdo";
import { handler } from "../../../../../server/api/handler";
import { describe } from "../../../../../server/services/automation/describe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** Turns a sentence into a filled-in form. Nothing is saved. */
export const POST = handler({ write: true, body: youDoDescribeSchema }, ({ userId, body }) => describe(userId, body.text));
