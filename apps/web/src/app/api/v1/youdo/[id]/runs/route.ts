import { handler } from "../../../../../../server/api/handler";
import { runs } from "../../../../../../server/services/automation/automation.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Its latest runs, newest first. */
export const GET = handler({}, ({ userId, params }) => runs(userId, params.id!));
