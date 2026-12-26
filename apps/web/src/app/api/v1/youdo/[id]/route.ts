import { youDoPatchSchema } from "@untitled/validation/youdo";
import { handler } from "../../../../../server/api/handler";
import { remove, update } from "../../../../../server/services/automation/automation.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Change one, or switch it on or off. */
export const PATCH = handler({ write: true, body: youDoPatchSchema }, ({ userId, params, body }) => update(userId, params.id!, body));

/** Delete one. What it wrote stays. */
export const DELETE = handler({ write: true }, ({ userId, params }) => remove(userId, params.id!));
