import { handler } from "../../../../../../server/api/handler";
import { completeInput } from "../../../../../../server/services/tasks/tasks.schema";
import { setTaskDone } from "../../../../../../server/services/tasks/tasks.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Tick or untick a to-do. A repeating one gets its next occurrence in the same step (see the service). */
export const POST = handler({ write: true, body: completeInput }, ({ userId, params, body }) => setTaskDone(userId, params.id, body));
