import { customWidgetSchema } from "@untitled/validation/customWidgets";
import { handler } from "../../../../server/api/handler";
import { create, data } from "../../../../server/services/widgets/widgets.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/** Your widgets, each with what it shows right now. `zone` is the device's time zone, which decides what "today" is; `home=1` adds the phone's ready-made ones. */
export const GET = handler({}, ({ userId, query }) => data(userId, query.get("zone"), query.get("home") === "1"));

export const POST = handler({ write: true, body: customWidgetSchema, status: 201 }, ({ userId, body }) => create(userId, body));
