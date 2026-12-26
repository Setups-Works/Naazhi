import { widgetPreviewSchema } from "@untitled/validation/customWidgets";
import { handler } from "../../../../../server/api/handler";
import { preview } from "../../../../../server/services/widgets/widgets.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/** What a widget would show, before it is saved. */
export const POST = handler({ write: true, body: widgetPreviewSchema }, ({ userId, body: { time_zone, ...input } }) => preview(userId, input, time_zone));
