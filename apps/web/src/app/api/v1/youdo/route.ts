import { youDoCreateSchema } from "@untitled/validation/youdo";
import { handler } from "../../../../server/api/handler";
import { create, overview } from "../../../../server/services/automation/automation.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Your YouDos, and how many run and have run this month. */
export const GET = handler({}, ({ userId }) => overview(userId));

/** Set one up. It starts paused when three are running already. */
export const POST = handler({ write: true, body: youDoCreateSchema, status: 201 }, ({ userId, body: { time_zone, ...input } }) => create(userId, input, time_zone));
