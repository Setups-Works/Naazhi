import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/env", async (o) => ({ ...(await o<object>()), serverEnv: () => ({ groqApiKey: "test" }) }));
import { groqProvider, shorten } from "../../src/server/providers/ai/groq";

const BIG = "openai/gpt-oss-120b";
const SMALL = "openai/gpt-oss-20b";
/** A stand-in for Groq where the models in `out` have used up their day. */
function groq(out: string[]) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
    if (url.endsWith("/models")) return Response.json({ data: [BIG, SMALL].map((id) => ({ id, active: true, context_window: 131072 })) });
    const { model } = JSON.parse(init!.body!) as { model: string };
    asked.push(model);
    if (out.includes(model)) return new Response("{}", { status: 429, headers: { "retry-after": "2000" } });
    return new Response('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n');
  });
  return asked;
}
const answer = async () => {
  let text = "";
  for await (const c of groqProvider.stream({ messages: [{ role: "user", content: "hi" }], model: BIG })) if (c.type === "text") text += c.text;
  return text;
};
afterEach(() => vi.unstubAllGlobals());

describe("a model that has used up its limit", () => {
  it("gives way to the other one", async () => {
    const asked = groq([BIG]);
    expect(await answer()).toBe("Hi");
    expect(asked).toEqual([BIG, SMALL]);
  });
  it("says honestly that it takes longer when both are out", async () => {
    groq([BIG, SMALL]);
    await expect(answer()).rejects.toThrow(/limit for now/);
  });
});

describe("a chat that has outgrown the key", () => {
  const long = "a".repeat(5000);
  it("keeps the instructions and the newest question whole", () => {
    const short = shorten([
      { role: "system", content: long },
      ...Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? ("assistant" as const) : ("user" as const), content: `${i}${long}` })),
      { role: "user", content: `last${long}` },
      { role: "system", content: "reminder" },
    ]);
    expect(short.map((m) => m.content.slice(0, 4))).toEqual(["aaaa", "2aaa", "3aaa", "4aaa", "5aaa", "last", "remi"]);
    expect(short[0].content).toBe(long);
    expect(short[5].content).toHaveLength(5004);
    expect(short[1].content.length).toBeLessThan(700);
  });
  it("tries once more with it", async () => {
    const sizes: number[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: { body: string }) => {
      sizes.push(init.body.length);
      return sizes.length === 1 ? new Response("{}", { status: 413 }) : new Response('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n');
    });
    let text = "";
    for await (const c of groqProvider.stream({ messages: [{ role: "user", content: long }, { role: "assistant", content: long }, { role: "user", content: "hi" }], model: BIG })) if (c.type === "text") text += c.text;
    expect(text).toBe("Hi");
    expect(sizes[1]).toBeLessThan(sizes[0] / 3);
  });
});
