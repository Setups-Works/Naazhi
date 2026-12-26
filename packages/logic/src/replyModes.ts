/** How much work the assistant puts into an answer. Research counts for one message and then goes back to quick: it is slow and uses much more of a plan. */
export const REPLY_MODES = [
  { id: "quick", label: "Quick", note: "Fast answers for everyday questions", waiting: "Thinking…" },
  { id: "think", label: "Think longer", note: "Works through harder questions first", waiting: "Thinking it through…" },
  { id: "deep", label: "Research", note: "Reads several pages and writes a report. For one message.", waiting: "Researching. This can take a minute…" },
] as const;
export type ReplyMode = (typeof REPLY_MODES)[number]["id"];
