import "server-only";
import { CITE, cleanUrl, MAX_SOURCES, sourceHost, sourcesBlock, splitSources, webStepBlock, type WebSource } from "@untitled/validation/web-sources";
import type { AiChunk } from "../../providers/ai";

type WebChunk = Extract<AiChunk, { type: "web" }>;
type Page = { url: string; title: string } | { output: string; results: WebSource[] };

/** `【3†L31-L36】`: page 3 of this answer, lines 31 to 36. */
const MARK = /^【(\d{1,3})†(?:L(\d+))?[^】]*】$/;
const LONGEST_MARK = 80;
/** Not a title but the part of a page that was shown. */
const PART = /viewing lines \d/i;

/** The first words of a page after its address: its title. */
function headline(output: string): string {
  const lines = output.split("\n").map((l) => l.replace(/^L\d+:\s?/, "").trim());
  const from = lines.findIndex((l) => /https?:\/\//.test(l));
  return from < 0 ? "" : lines.slice(from + 1, from + 3).filter((l) => l && !l.startsWith("#") && !PART.test(l)).join(" ");
}

/**
 * Follows what a model does on the web while it answers: turns its page marks into numbered links as the text arrives, and keeps the list
 * of pages for the end. The addresses come only from the provider's own record of what was opened, never from what the model or a page
 * wrote, so a source on a card is a page that was really read.
 */
export class WebTrail {
  private pages = new Map<number, Page>();
  private cited: WebSource[] = [];
  private held = "";
  used = false;

  /** Takes one step; returns what the person may be shown about it. */
  step(c: WebChunk): string {
    this.used = true;
    if (!c.page) return c.action === "search" && c.query ? webStepBlock({ search: c.query }) : "";
    const results = c.page.results.flatMap((r) => {
      const url = cleanUrl(r.url);
      return url ? [{ url, title: r.title }] : [];
    });
    if (c.action === "search") {
      this.pages.set(c.index, { output: c.page.output, results });
      return "";
    }
    // Looking for words inside a page (find) is a page of its own to the model, but the same address.
    const url = results[0]?.url ?? cleanUrl(/URL:\s*(?:\n?L\d+:\s*)?(https?:\/\/\S+)/.exec(c.page.output)?.[1] ?? "");
    if (!url) return "";
    const known = [...this.pages.values()].find((p): p is { url: string; title: string } => "url" in p && p.url === url);
    const named = [...this.pages.values()].flatMap((p) => ("results" in p ? p.results : [])).find((r) => r.url === url)?.title;
    // The provider names some pages after the part it showed ("example.com - viewing lines 0 - 367 of 367"): the search result knows better.
    const title = [results[0]?.title, known?.title, named, headline(c.page.output)].find((t) => t && !PART.test(t));
    this.pages.set(c.index, { url, title: title ?? sourceHost(url) });
    return known ? "" : webStepBlock({ read: sourceHost(url) });
  }

  /** The text with its page marks turned into links. The start of a mark is kept back until the rest arrives. */
  push(text: string): string {
    this.held += text;
    let out = "";
    for (;;) {
      const at = this.held.indexOf("【");
      if (at < 0) {
        out += this.held;
        this.held = "";
        return out;
      }
      out += this.held.slice(0, at);
      this.held = this.held.slice(at);
      const end = this.held.indexOf("】");
      if (end < 0 && this.held.length < LONGEST_MARK) return out;
      const mark = end < 0 ? this.held : this.held.slice(0, end + 1);
      this.held = this.held.slice(mark.length);
      out += this.link(mark);
    }
  }

  /** Whatever was still kept back when the answer ended. */
  end(): string {
    const rest = this.held;
    this.held = "";
    return MARK.test(rest) || /^【\d/.test(rest) ? "" : rest;
  }

  private link(mark: string): string {
    const m = MARK.exec(mark);
    if (!m) return mark; // these brackets are ordinary punctuation in some languages
    const source = this.resolve(Number(m[1]), m[2] ? Number(m[2]) : null);
    if (!source) return "";
    let i = this.cited.findIndex((s) => s.url === source.url);
    if (i < 0) {
      if (this.cited.length >= MAX_SOURCES) return "";
      i = this.cited.push(source) - 1;
    }
    return ` [${i + 1}](${source.url})`;
  }

  private resolve(index: number, line: number | null): WebSource | null {
    const page = this.pages.get(index);
    if (!page) return null;
    if ("url" in page) return page;
    // A mark on a list of results: the result whose lines it points into is the last one that starts before that line.
    let hit = -1;
    let at = -1;
    for (const l of page.output.split("\n")) {
      const n = /^L(\d+):/.exec(l);
      if (n) at = Number(n[1]);
      if (line !== null && at > line) break;
      const start = /【(\d+)†/.exec(l);
      if (start) hit = Number(start[1]);
      if (line === null && hit >= 0) break;
    }
    return page.results[hit] ?? page.results[0] ?? null;
  }

  /** The list for the end of the answer: the pages it points at, then the others that were read; for a search alone, its first results. */
  sources(): WebSource[] {
    const out = [...this.cited];
    const add = (s: WebSource) => {
      if (out.length < MAX_SOURCES && !out.some((x) => x.url === s.url)) out.push(s);
    };
    for (const p of this.pages.values()) if ("url" in p) add(p);
    if (!out.length) for (const p of this.pages.values()) if ("results" in p) p.results.slice(0, 5).forEach(add);
    return out;
  }
}

/**
 * The finished answer with its real sources. A list the model wrote itself is dropped, and in an answer that opened nothing, so are
 * numbered links: they would look like proof of a page nobody read.
 */
export function withSources(answer: string, trail: WebTrail, room = Infinity): string {
  const { body } = splitSources(answer);
  if (!trail.used) return body.replace(CITE, (_all, _n: string, url: string) => `[${sourceHost(url)}](${url})`);
  const list = sourcesBlock(trail.sources());
  return `${body.slice(0, room - list.length).trimEnd()}${list}`;
}
