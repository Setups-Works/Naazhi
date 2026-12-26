import { describe, expect, it } from "vitest";
import { cleanUrl, sourceHost, sourcesBlock, splitSources, takeWebSteps, webStepBlock, withoutSources } from "./webSources";
import { parseChatActions } from "./chatActions";

const two = [
  { title: "Best [2026] headphones | Guide\nmore", url: "https://www.example.com/a_(b)" },
  { title: "", url: "https://news.example.org/x" },
];

describe("sources of an answer", () => {
  it("reads back what it wrote", () => {
    const text = `They cost 98 dollars [1](https://www.example.com/a_%28b%29).${sourcesBlock(two)}`;
    const { body, sources } = splitSources(text);
    expect(body).toBe("They cost 98 dollars [1](https://www.example.com/a_%28b%29).");
    expect(sources).toEqual([
      { title: "Best 2026 headphones | Guide more", url: "https://www.example.com/a_%28b%29" },
      { title: "news.example.org", url: "https://news.example.org/x" },
    ]);
    expect(withoutSources(text)).toBe("They cost 98 dollars.");
  });
  it("only accepts web addresses", () => {
    expect(cleanUrl("javascript:alert(1)")).toBeNull();
    expect(cleanUrl("https://user:pw@example.com")).toBeNull();
    expect(sourcesBlock([{ title: "x", url: "data:text/html,1" }])).toBe("");
  });
  it("leaves an ordinary list alone", () => {
    const text = "**Sources**\n- my aunt\n- [a](https://example.com)";
    expect(splitSources(text)).toEqual({ body: text, sources: [] });
  });
  it("comes out of a chat answer together with its drafts", () => {
    const r = parseChatActions(`Done.\n<create-item>{"kind":"note","title":"T","body":"B"}</create-item>${sourcesBlock(two)}`);
    expect(r.body).toBe("Done.");
    expect(r.proposals).toHaveLength(1);
    expect(r.sources).toHaveLength(2);
  });
  it("names the site", () => expect(sourceHost("https://www.tomsguide.com/audio?x=1")).toBe("tomsguide.com"));
});

describe("steps while the answer is on its way", () => {
  const one = webStepBlock({ search: "a <b> c" });
  it("takes them out, whole or partly arrived", () => {
    expect(takeWebSteps(`${one}${webStepBlock({ read: "example.com" })}Hello`)).toEqual({ text: "Hello", steps: [{ search: "a <b> c" }, { read: "example.com" }] });
    for (let i = 2; i < one.length; i++) expect(takeWebSteps(`Hi${one.slice(0, i)}`).text).toBe("Hi");
  });
  it("leaves other text as it is", () => expect(takeWebSteps("  a < b")).toEqual({ text: "  a < b", steps: [] }));
});
