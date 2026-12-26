/**
 * Web pages behind an answer. The answer keeps them as ordinary Markdown, a numbered link in the text (`[1](https://…)`) and a list under
 * a "Sources" line at the very end, so a copy, an export, a shared chat or an older app still reads well. Only the server adds the list,
 * from the pages that were really opened; one written by the model is taken out first (see services/ai/webSearch.ts).
 */
export type WebSource = { title: string; url: string };

export const MAX_SOURCES = 8;
const HEAD = "**Sources**";
const LIST = /\n*\*\*Sources\*\*\n((?:- \[[^\]\n]+\]\(https?:\/\/[^)\s]+\)(?:\n|$))+)\s*$/;
/** A numbered link to a page. */
export const CITE = /\[(\d{1,2})\]\((https?:\/\/[^)\s]+)\)/g;

/** A web address that is safe to open and to write inside a Markdown link, or null. */
export function cleanUrl(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    return u.href.replace(/\(/g, "%28").replace(/\)/g, "%29").slice(0, 600);
  } catch {
    return null;
  }
}

/** "www.tomsguide.com" → "tomsguide.com". */
export function sourceHost(url: string): string {
  return /^https?:\/\/(?:www\.)?([^/:?#]+)/i.exec(url)?.[1] ?? url;
}

const cleanTitle = (t: string) => t.replace(/\\([|*_])/g, "$1").replace(/[[\]\n\r<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);

/** The list as it is saved at the end of an answer. */
export function sourcesBlock(sources: WebSource[]): string {
  const lines = sources.flatMap((s) => {
    const url = cleanUrl(s.url);
    return url ? [`- [${cleanTitle(s.title) || sourceHost(url)}](${url})`] : [];
  });
  return lines.length ? `\n\n${HEAD}\n${lines.slice(0, MAX_SOURCES).join("\n")}` : "";
}

/** Splits a saved answer into its text and its sources. */
export function splitSources(text: string): { body: string; sources: WebSource[] } {
  const m = LIST.exec(text);
  if (!m) return { body: text, sources: [] };
  const sources = [...m[1]!.matchAll(/- \[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g)].slice(0, MAX_SOURCES).map((x) => ({ title: x[1]!, url: x[2]! }));
  return { body: text.slice(0, m.index).trimEnd(), sources };
}

/** An answer without its numbered links and list, for the places that need only the words (what the model reads again). */
export function withoutSources(text: string): string {
  return splitSources(text).body.replace(new RegExp(` ?${CITE.source}`, "g"), "");
}

/* ---------- what the assistant is doing on the web, shown while the answer is on its way and never saved ---------- */

export type WebStep = { search: string } | { read: string };
const STEP = /<web-step>([\s\S]*?)<\/web-step>/g;
const STEP_TAG = "<web-step>";

export const webStepBlock = (s: WebStep) => `${STEP_TAG}${JSON.stringify(s).replace(/</g, "\\u003c")}</web-step>`;

/** Takes the steps out of a streaming reply; one that has only partly arrived is hidden too. */
export function takeWebSteps(reply: string): { text: string; steps: WebStep[] } {
  const steps: WebStep[] = [];
  let text = reply.replace(STEP, (_all, json: string) => {
    try {
      const s = JSON.parse(json) as Partial<Record<"search" | "read", unknown>>;
      if (typeof s.search === "string") steps.push({ search: s.search.slice(0, 200) });
      else if (typeof s.read === "string") steps.push({ read: s.read.slice(0, 100) });
    } catch {
      /* not a step */
    }
    return "";
  });
  const unfinished = text.indexOf(STEP_TAG);
  if (unfinished >= 0) text = text.slice(0, unfinished);
  const open = text.lastIndexOf("<");
  if (open >= 0 && text.length - open > 1 && STEP_TAG.startsWith(text.slice(open))) text = text.slice(0, open);
  return { text: steps.length ? text.trimStart() : text, steps };
}
