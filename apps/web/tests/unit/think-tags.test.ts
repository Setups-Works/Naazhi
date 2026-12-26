import { describe, expect, it } from "vitest";
import { thinkStripper } from "../../src/server/providers/ai/thinkTags";

const run = (text: string, size: number) => {
  const s = thinkStripper();
  let out = "";
  for (let i = 0; i < text.length; i += size) out += s.push(text.slice(i, i + size));
  return out + s.end();
};
describe("thinking in front of an answer", () => {
  it.each([1, 3, 8, 500])("is left out (pieces of %i)", (n) => {
    expect(run("<think>\nHmm </b> 2+2\n</think>\n\nFour.", n)).toBe("Four.");
    expect(run("Four.", n)).toBe("Four.");
    expect(run("<b>Four</b>", n)).toBe("<b>Four</b>");
    expect(run("<thi", n)).toBe("<thi");
    expect(run("<think>never finished", n)).toBe("");
  });
});
