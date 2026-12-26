import "server-only";
import { estimateTokens } from "@untitled/logic/billing";
import { localDateIn, monthBounds, nextRun, YOUDO_LIMITS, type YouDoRun } from "@untitled/logic/youdo";
import { parseChatActions } from "@untitled/validation";
import { sourcesBlock, withoutSources } from "@untitled/validation/web-sources";
import type { ComposioRow } from "@untitled/types";
import * as repo from "../../repositories/automations.repository";
import type { AutomationRow } from "../../repositories/automations.repository";
import { userDb } from "../../db/builders";
import { ForbiddenError, ServiceError } from "../../errors";
import { AiProviderError, defaultProvider, type AiMessage, type AiProvider, type AiRequest } from "../../providers/ai";
import { customProvider } from "../../providers/ai/custom";
import { nvidiaProvider } from "../../providers/ai/nvidia";
import { createNote } from "../../repositories/notes.repository";
import { calendarFor } from "../../../lib/dates";
import { aiAccessFor, type AiAccess } from "../billing/billing.service";
import { settleBlocks } from "../ai/chat";
import { YOUDO_PROMPT, YOUDO_WEB_PROMPT } from "../ai/prompts/youdo";
import { WebTrail, withSources } from "../ai/webSearch";
import { listComposioItems } from "../composio";
import { notifyUsers } from "../notifications/notifications.service";
import { readFor } from "./reads";

const LIMITS = { chars: 15_000, findings: 9_000, oneCallMs: 100_000, atOnce: 3, retryMs: 10 * 60_000, retries: 3, giveUp: 6, tooLateMs: 3 * 3_600_000, seenMail: 200 } as const;
/** How often an email trigger looks. The cron job comes round every ten minutes. */
const MAIL_EVERY_MS = 9 * 60_000;

/* ---------- the writing ---------- */

type Ai = { provider: AiProvider; helper: AiProvider | null; model?: string; credentials?: AiRequest["credentials"]; record: AiAccess["record"] };

export async function aiFor(userId: string): Promise<Ai> {
  const access = await aiAccessFor(userId);
  if (access.byo) return { provider: customProvider, helper: null, model: access.byo.model, credentials: { apiKey: access.byo.apiKey, baseUrl: access.byo.baseUrl }, record: access.record };
  const provider = defaultProvider();
  if (!provider) throw new ServiceError(400, "AI isn’t set up on this server.");
  return { provider, helper: nvidiaProvider.isAvailable() ? nvidiaProvider : null, record: access.record };
}

/** One complete answer. A second AI, when there is one, stands in if the first can't start or breaks off. */
export async function write(ai: Ai, messages: AiMessage[], web: boolean, keepLinks = false): Promise<string> {
  let failure: unknown;
  for (const provider of [ai.provider, web ? null : ai.helper]) {
    if (!provider) continue;
    const trail = new WebTrail();
    let full = "";
    let usage: { inputTokens: number; outputTokens: number } | undefined;
    try {
      const own = provider === ai.provider ? { model: ai.model, credentials: ai.credentials } : {};
      for await (const c of provider.stream({ messages, ...own, signal: AbortSignal.timeout(LIMITS.oneCallMs), effort: "medium", ...(web ? { web: "required" as const } : {}) })) {
        if (c.type === "text") full += trail.push(c.text);
        else if (c.type === "web") trail.step(c);
        else if (c.type === "done") usage = c.usage;
      }
      full += trail.end();
      if (!usage && !full.trim()) throw new AiProviderError("The AI took too long.", provider.id, "failed");
      await ai.record(usage ?? { inputTokens: estimateTokens(messages.reduce((n, m) => n + m.content.length, 0)), outputTokens: estimateTokens(full.length) }, provider.id).catch(() => undefined);
      if (full.trim()) return keepLinks ? full : withSources(full, trail, LIMITS.chars);
    } catch (e) {
      failure ??= e;
    }
  }
  throw failure ?? new AiProviderError("The AI gave no answer.", ai.provider.id, "failed");
}

async function resultOf(a: AutomationRow, mail?: ComposioRow[]): Promise<string> {
  const ai = await aiFor(a.user_id);
  const today = localDateIn(a.time_zone);
  const task = `<task>\n${a.instruction}\n</task>`;
  const canWeb = a.reads.includes("web") && ai.provider.can?.includes("web") === true;
  let findings = "";
  let sources = "";
  if (canWeb) {
    // Two steps on purpose: whoever is on the web never sees the person's data, so a page can't talk it into carrying any of it out.
    const found = await write(ai, [{ role: "system", content: `${YOUDO_WEB_PROMPT} ${calendarFor(today)}` }, { role: "user", content: task }], true);
    findings = withoutSources(found).slice(0, LIMITS.findings);
    sources = sourcesBlock(parseChatActions(found).sources);
  }
  const data = await readFor(a.user_id, a.reads, today, mail);
  const system = [
    YOUDO_PROMPT.system,
    a.deliver === "chat" ? YOUDO_PROMPT.drafts : YOUDO_PROMPT.noDrafts,
    findings ? "Keep the numbered links of the findings, exactly as they are, after the facts they belong to." : "",
    a.reads.includes("web") && !canWeb ? "This needed the web, which the chosen AI can’t search. Say that in one short line." : "",
    calendarFor(today),
  ];
  const text = await write(
    ai,
    [
      { role: "system", content: system.filter(Boolean).join(" ") },
      { role: "user", content: [task, findings && `<web-findings>\n${findings.replace(/<\/web-findings/gi, "‹/web-findings")}\n</web-findings>`, data].filter(Boolean).join("\n\n") },
    ],
    false,
    Boolean(findings),
  );
  // The second writer never went on the web, so its numbered links are checked against the pages the first one read.
  const body = findings ? text.replace(/\[(\d{1,2})\]\((https?:\/\/[^)\s]+)\)/g, (all, _n: string, url: string) => (sources.includes(url) ? all : "")) : text;
  // No picture is loaded by itself: its address could tell someone that this was opened, or carry words out.
  const safe = body.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  return `${settleBlocks(safe, "", a.instruction, today).trim().slice(0, LIMITS.chars)}${sources}`;
}

/* ---------- where it goes ---------- */

async function deliver(a: AutomationRow, text: string): Promise<{ chat_id: string | null; note_id: string | null; url: string }> {
  const db = userDb(a.user_id);
  if (a.deliver === "note") {
    const { body, sources } = parseChatActions(text);
    const note = await createNote(db, { title: `${a.title} · ${localDateIn(a.time_zone)}`.slice(0, 200), body: `${body}${sourcesBlock(sources)}` });
    return { chat_id: null, note_id: note.id, url: `/note/${note.id}` };
  }
  let chatId = a.chat_id;
  if (!chatId) {
    const { data, error } = await db.from("chats").insert({ title: a.title }).select("id").single();
    if (error || !data) throw new Error("Could not open a chat");
    chatId = (data as { id: string }).id;
    await repo.setChat(a.user_id, a.id, chatId);
  }
  const { error } = await db.from("chat_messages").insert({ chat_id: chatId, role: "assistant", body: text });
  if (error) throw new Error("Could not save the result");
  await db.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);
  return { chat_id: chatId, note_id: null, url: `/chat?chat=${chatId}` };
}

/** The first words of a result, for the list and the notification. */
const preview = (text: string) =>
  parseChatActions(text)
    .body.replace(/\s*\[\d{1,2}\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/[#*_>`|]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

const wordsFor = (e: unknown) => (e instanceof ServiceError || e instanceof AiProviderError ? e.message : "Something went wrong. It will try again.").slice(0, 300);

type Outcome = { run: YouDoRun; error: unknown } | "busy" | "used_up";

async function runOnce(a: AutomationRow, tell: boolean, mail?: ComposioRow[]): Promise<Outcome> {
  const started = await repo.startRun(a.user_id, a.id, monthBounds().start, YOUDO_LIMITS.runsPerMonth);
  if (typeof started === "string") return started;
  try {
    const text = await resultOf(a, mail);
    const to = await deliver(a, text);
    const summary = preview(text) || "Ready.";
    const run = await repo.finishRun(a.user_id, started.id, { status: "done", summary, chat_id: to.chat_id, note_id: to.note_id });
    if (tell) await notifyUsers([a.user_id], { kind: "youdo", title: a.title, body: summary, url: to.url }).catch(() => undefined);
    return { run, error: null };
  } catch (error) {
    return { run: await repo.finishRun(a.user_id, started.id, { status: "failed", summary: wordsFor(error) }), error };
  }
}

export async function runNow(a: AutomationRow): Promise<YouDoRun> {
  const out = await runOnce(a, false);
  if (out === "busy") throw new ServiceError(409, "This one is already running.");
  if (out === "used_up") throw new ForbiddenError(`You’ve used all ${YOUDO_LIMITS.runsPerMonth} runs of this month.`);
  if (out.error) throw out.error instanceof ServiceError ? out.error : new ServiceError(429, out.run.summary);
  return out.run;
}

/* ---------- the ones that are due ---------- */

async function stopAndTell(a: AutomationRow, problem: string) {
  await repo.stop(a.user_id, a.id, problem);
  await notifyUsers([a.user_id], { kind: "youdo", title: `${a.title} is paused`, body: problem, url: "/notifications" }).catch(() => undefined);
}

async function runDue(a: AutomationRow): Promise<boolean> {
  const natural = () => new Date(a.trigger === "email" ? Date.now() + MAIL_EVERY_MS : nextRun(a, a.time_zone)).toISOString();
  let mail: ComposioRow[] | undefined;
  let seen: string[] | undefined;
  if (a.trigger === "email") {
    let found: ComposioRow[];
    try {
      found = (await listComposioItems(a.user_id, "gmail", "inbox", a.mail_match)).rows;
    } catch {
      if (a.failures + 1 >= LIMITS.giveUp) await stopAndTell(a, "Naazhi can’t reach your Gmail. Connect it again in Settings, then switch this on.");
      else await repo.release(a.user_id, a.id, natural(), a.failures + 1);
      return false;
    }
    const known = a.seen_mail;
    seen = [...(known ?? []), ...found.map((m) => m.id).filter((id) => !known?.includes(id))].slice(-LIMITS.seenMail);
    mail = known ? found.filter((m) => !known.includes(m.id)) : [];
    if (!mail.length) {
      await repo.release(a.user_id, a.id, natural(), 0, seen);
      return false;
    }
  } else if (a.next_run_at && Date.now() - Date.parse(a.next_run_at) > LIMITS.tooLateMs) {
    // A morning read in the evening helps nobody.
    await repo.noteSkipped(a.user_id, a.id, "Naazhi was busy at that time. The next one comes as planned.");
    await repo.release(a.user_id, a.id, natural(), 0);
    return false;
  }

  const out = await runOnce(a, true, mail);
  if (out === "used_up") {
    // It stays on: next month it goes on by itself. Told once per automation, by the skipped run in its list.
    await repo.noteSkipped(a.user_id, a.id, `All ${YOUDO_LIMITS.runsPerMonth} runs of this month are used.`);
    const { end } = monthBounds();
    await repo.release(a.user_id, a.id, a.trigger === "email" ? end : new Date(nextRun(a, a.time_zone, Date.parse(end))).toISOString(), 0, seen);
    return false;
  }
  if (out === "busy") {
    await repo.release(a.user_id, a.id, new Date(Date.now() + LIMITS.retryMs).toISOString(), a.failures);
    return false;
  }
  if (!out.error) {
    await repo.release(a.user_id, a.id, natural(), 0, seen);
    return true;
  }
  // No plan, no credit, no key: trying again won't help until the person does something about it.
  if (out.error instanceof ForbiddenError) await stopAndTell(a, out.run.summary);
  else if (a.failures + 1 >= LIMITS.giveUp) await stopAndTell(a, `It didn’t work ${LIMITS.giveUp} times in a row. Last problem: ${out.run.summary}`);
  else {
    const soon = a.failures + 1 < LIMITS.retries;
    await repo.release(a.user_id, a.id, soon ? new Date(Date.now() + LIMITS.retryMs).toISOString() : natural(), a.failures + 1);
  }
  return false;
}

/** Works through what is due, a few at a time, until nothing is left or the time is up. Called by /api/cron/youdo. */
export async function runDueAutomations(budgetMs: number): Promise<{ done: number; looked: number }> {
  const until = Date.now() + budgetMs;
  let done = 0;
  let looked = 0;
  while (Date.now() < until) {
    const batch = await repo.claimDue(LIMITS.atOnce);
    if (!batch.length) break;
    looked += batch.length;
    const results = await Promise.all(
      batch.map((a) =>
        runDue(a).catch((e: unknown) => {
          console.error("automation failed", e instanceof Error ? e.name : "unknown error");
          return false; // it is free again after 15 minutes
        }),
      ),
    );
    done += results.filter(Boolean).length;
  }
  return { done, looked };
}
