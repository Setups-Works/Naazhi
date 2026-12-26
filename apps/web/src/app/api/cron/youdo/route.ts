import { timingSafeEqual } from "node:crypto";
import { json } from "../../../../server/http";
import { serverEnv } from "../../../../config";
import { runDueAutomations } from "../../../../server/services/automation/run";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/** New ones are started for this long; the last ones then have time to finish before the request ends. */
const BUDGET_MS = 90_000;

function authorised(req: Request) {
  const secret = serverEnv().cronSecret;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/** Every ten minutes: run the YouDos that are due. Called by .github/workflows/cron-notifications.yml with CRON_SECRET. */
export async function POST(req: Request) {
  if (!authorised(req)) return json({ error: "Not allowed." }, 401);
  return json({ data: await runDueAutomations(BUDGET_MS) });
}
