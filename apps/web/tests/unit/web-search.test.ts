import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { splitSources } from "@untitled/validation/web-sources";
import { WebTrail, withSources } from "../../src/server/services/ai/webSearch";

const results = [
  { title: "First", url: "https://one.example.com/a" },
  { title: "Second", url: "https://two.example.com/b" },
];
function trail() {
  const t = new WebTrail();
  expect(t.step({ type: "web", action: "search", index: 0, query: "prices" })).toContain('"search":"prices"');
  t.step({ type: "web", action: "search", index: 0, query: "prices", page: { output: "L0: \nL4: * 【0†First†one】\nL8: * 【1†Second†two】\nL10: text", results } });
  expect(t.step({ type: "web", action: "read", index: 1 })).toBe("");
  expect(t.step({ type: "web", action: "read", index: 1, page: { output: "L0: \nL1: URL:\nL2: https://two.example.com/b\nL3: Second", results: [] } })).toContain("two.example.com");
  return t;
}

describe("web search in an answer", () => {
  it("turns page marks into numbered links, however the text is cut", () => {
    const text = "Costs 98 dollars【1†L31-L36】, or 120【0†L4-L5】. Again【1†L2】.";
    for (const size of [1, 3, 7, 200]) {
      const t = trail();
      let out = "";
      for (let i = 0; i < text.length; i += size) out += t.push(text.slice(i, i + size));
      out += t.end();
      expect(out).toBe("Costs 98 dollars [1](https://two.example.com/b), or 120 [2](https://one.example.com/a). Again [1](https://two.example.com/b).");
      expect(splitSources(withSources(out, t)).sources.map((s) => s.title)).toEqual(["Second", "First"]);
    }
  });
  it("drops marks to pages that were never opened and keeps ordinary brackets", () => {
    const t = trail();
    expect(t.push("x【9†L1】 【重要】 y") + t.end()).toBe("x 【重要】 y");
  });
  it("only lists pages the provider really opened", () => {
    const t = trail();
    const out = withSources("Text\n\n**Sources**\n- [Fake](https://fake.example.com)", t);
    expect(out).not.toContain("fake");
    expect(out).toContain("two.example.com");
  });
  it("doesn't let an answer without a search look checked", () => {
    expect(withSources("Yes [1](https://fake.example.com/x).", new WebTrail())).toBe("Yes [fake.example.com](https://fake.example.com/x).");
  });
  it("keeps the list when a long answer is cut", () => {
    const out = withSources("a".repeat(5000), trail(), 1000);
    expect(out.length).toBeLessThanOrEqual(1000);
    expect(splitSources(out).sources).toHaveLength(1);
  });
  it("never names a page after the part that was shown", () => {
    const part = "three.example.com - viewing lines 0 - 73 of 73";
    const url = "https://three.example.com/c";
    for (const [output, title] of [[`L1: URL:\nL2: ${url}\nL3: ${part}\nL4: Real name`, "Real name"], [`L1: URL:\nL2: ${url}\nL3: ${part}`, "three.example.com"]]) {
      const t = new WebTrail();
      t.step({ type: "web", action: "read", index: 2, page: { output, results: [{ url, title: part }] } });
      expect(t.sources()).toEqual([{ url, title }]);
    }
  });
});
