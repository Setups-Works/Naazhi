/**
 * Some models write their thinking into the answer, between <think> and </think>, before the answer itself. This leaves it out of a
 * stream, however the tags are cut into pieces.
 */
export function thinkStripper() {
  let held = "";
  let state: "start" | "thinking" | "gap" | "answer" = "start";
  /** The empty lines between the thinking and the answer belong to neither. */
  const begin = (text: string) => {
    const t = text.trimStart();
    state = t ? "answer" : "gap";
    return t;
  };
  return {
    push(text: string): string {
      if (state === "answer") return text;
      if (state === "gap") return begin(text);
      held += text;
      if (state === "start") {
        const t = held.trimStart();
        if ("<think>".startsWith(t.slice(0, 7)) && t.length < 7) return "";
        if (t.startsWith("<think>")) state = "thinking";
        else {
          state = "answer";
          return held;
        }
      }
      const end = held.indexOf("</think>");
      if (end < 0) return "";
      return begin(held.slice(end + 8));
    },
    /** What was kept back when the stream ended: nothing if it was only thinking. */
    end: () => (state === "start" ? held : ""),
  };
}
