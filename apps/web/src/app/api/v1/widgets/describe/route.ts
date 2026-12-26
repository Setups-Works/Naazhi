import { widgetDescribeSchema } from "@untitled/validation/customWidgets";
import { handler } from "../../../../../server/api/handler";
import { describe } from "../../../../../server/services/widgets/widgets.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** Turns a sentence into a filled-in widget. Nothing is saved. */
export const POST = handler({ write: true, body: widgetDescribeSchema }, ({ userId, body }) => describe(userId, body.text));
