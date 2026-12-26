import { customWidgetSchema } from "@untitled/validation/customWidgets";
import { handler } from "../../../../../server/api/handler";
import { remove, update } from "../../../../../server/services/widgets/widgets.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const PATCH = handler({ write: true, body: customWidgetSchema }, ({ userId, params, body }) => update(userId, params.id!, body));
export const DELETE = handler({ write: true }, ({ userId, params }) => remove(userId, params.id!));
