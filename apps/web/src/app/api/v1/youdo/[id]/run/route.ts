import { handler } from "../../../../../../server/api/handler";
import { run } from "../../../../../../server/services/automation/automation.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/** Run it now. Answers when the result is ready. */
export const POST = handler({ write: true }, ({ userId, params }) => run(userId, params.id!));
