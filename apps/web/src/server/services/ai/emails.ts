import { isEmailDraft } from "@untitled/validation";

/** The words of a line without Markdown, spacing or case, so the same sentence is found whether or not it was set in bold. */
const words = (line: string) => line.replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();

/** A drafted email's body as it should be sent: models like to start it with the subject and to sign it “[Your Name]”. */
export function tidyEmailBody(body: string, subject: string): string {
  const lines = body.trim().split("\n");
  const s = words(subject);
  // “Subject: Leave on 5 January” in any language: a short label, a colon, then the subject itself.
  const label = /^\W*[^\s:：][^:：]{0,20}[:：]\s*(.+)$/u.exec(lines[0]);
  if (s && lines.length > 1 && label && words(label[1]) === s) lines.shift();
  while (lines.length > 1 && /^\s*(\[[^\]\n]{1,40}\])?\s*$/.test(lines[lines.length - 1])) lines.pop();
  return lines.join("\n").trim();
}

/**
 * The email belongs on its card only. When the reply also holds its text, everything from where the email begins is cut from the reply;
 * the drafts after it stay. Only a reply that repeats the email's own first full paragraph is touched.
 */
export function emailOnlyOnCard(reply: string): string {
  const at = reply.indexOf("<create-item>");
  if (at < 0) return reply;
  let email: { subject: string; body: string } | null = null;
  for (const m of reply.matchAll(/<create-item>([\s\S]*?)<\/create-item>/g)) {
    try {
      const a = JSON.parse(m[1]) as { kind?: string; subject?: unknown; body?: unknown };
      if (a.kind && isEmailDraft(a.kind) && typeof a.body === "string") email ??= { subject: typeof a.subject === "string" ? a.subject : "", body: a.body };
    } catch {
      /* not a draft we can read */
    }
  }
  if (!email) return reply;
  const own = new Set(email.body.split("\n").map(words).filter(Boolean));
  const telling = [...own].find((l) => l.length >= 40);
  const lines = reply.slice(0, at).split("\n");
  if (!telling || !lines.some((l) => words(l) === telling)) return reply;
  const subject = words(email.subject);
  const begins = lines.findIndex((l) => own.has(words(l)) || (subject && words(l).endsWith(subject) && words(l).length <= subject.length + 20));
  const kept = lines.slice(0, begins).join("\n").replace(/[\s\-*_`>]+$/, "");
  // Nothing would be left to read: better a repeated email than an empty answer.
  return kept.trim() ? `${kept}\n${reply.slice(at)}` : reply;
}
