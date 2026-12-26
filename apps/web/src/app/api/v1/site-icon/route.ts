import { ServiceError } from "../../../../server/errors";
import { unauthorized } from "../../../../server/http";
import { siteIcon } from "../../../../server/services/siteIcon/siteIcon.service";
import { currentUser } from "../../../../server/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** A website's icon (`?host=example.com`) for the sources under an answer. The browser keeps it, also when there is none. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return unauthorized();
  try {
    const { type, body } = await siteIcon(user.id, new URL(req.url).searchParams.get("host") ?? "");
    return new Response(new Uint8Array(body), {
      headers: { "content-type": type, "cache-control": "private, max-age=2592000", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" },
    });
  } catch (e) {
    const status = e instanceof ServiceError ? e.status : 404;
    return new Response(null, { status, headers: { "cache-control": status === 404 ? "private, max-age=86400" : "no-store" } });
  }
}
