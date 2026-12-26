import "server-only";
import { NotFoundError, ServiceError } from "../../errors";
import { underLimit } from "../../rateLimit";
import { safeGetBytes } from "../rss/safeFetch";

const MAX_BYTES = 100_000;
const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i;

/** What kind of picture the bytes really are; the site's own word for it isn't trusted. SVG is left out: it can hold scripts. */
export function pictureType(b: Buffer): string | null {
  const hex = b.subarray(0, 4).toString("hex");
  if (hex === "89504e47") return "image/png";
  if (hex === "00000100") return "image/x-icon";
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex === "47494638") return "image/gif";
  if (hex === "52494646" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** A website's small icon, for the round source marks under an answer. Fetched with the guards of safeFetch (public addresses only). */
export async function siteIcon(userId: string, host: string): Promise<{ type: string; body: Buffer }> {
  const none = () => new NotFoundError("No icon.");
  if (!HOST.test(host)) throw none();
  if (!(await underLimit(`site-icon:${userId}`, 300, 3600))) throw new ServiceError(429, "Too many requests.");
  const got = await safeGetBytes(`https://${host}/favicon.ico`, "image/png, image/x-icon, image/*;q=0.8").catch(() => null);
  const type = got && got.body.length <= MAX_BYTES ? pictureType(got.body) : null;
  if (!got || !type) throw none();
  return { type, body: got.body };
}
