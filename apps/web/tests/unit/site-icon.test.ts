import { describe, expect, it, vi } from "vitest";

const got = vi.hoisted(() => ({ asked: [] as string[], body: Buffer.alloc(0) }));
vi.mock("../../src/server/services/rss/safeFetch", () => ({ safeGetBytes: async (url: string) => (got.asked.push(url), { url, body: got.body }) }));
import { siteIcon } from "../../src/server/services/siteIcon/siteIcon.service";

describe("a website's icon", () => {
  it("passes on a real picture", async () => {
    got.body = Buffer.from("89504e470d0a1a0a", "hex");
    expect((await siteIcon("u", "example.com")).type).toBe("image/png");
    expect(got.asked).toEqual(["https://example.com/favicon.ico"]);
  });
  it("refuses pages, SVG and very large files", async () => {
    for (const body of [Buffer.from("<html>"), Buffer.from("<svg onload='x'/>"), Buffer.concat([Buffer.from("89504e47", "hex"), Buffer.alloc(200_000)])]) {
      got.body = body;
      await expect(siteIcon("u", "example.com")).rejects.toThrow(/No icon/);
    }
  });
  it.each(["localhost", "127.0.0.1", "example.com/x", "a@example.com", "example.com:22", "[::1]", ""])("doesn't ask %s", async (host) => {
    got.asked.length = 0;
    await expect(siteIcon("u", host)).rejects.toThrow(/No icon/);
    expect(got.asked).toEqual([]);
  });
});
