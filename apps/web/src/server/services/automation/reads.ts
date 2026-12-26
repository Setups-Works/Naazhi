import "server-only";
import { addDays } from "@untitled/logic/dates";
import type { YouDoRead } from "@untitled/logic/youdo";
import type { ComposioRow } from "@untitled/types";
import { userDb } from "../../db/builders";
import * as rss from "../../repositories/rss.repository";
import { listComposioItems } from "../composio";
import { healthContextFor } from "../health/health.service";
import { refreshFeeds } from "../rss/rss.service";

/** How much of each kind goes along: enough for a summary, small enough for every model. */
const MAX = { tasks: 60, done: 40, entries: 14, entry: 1500, notes: 10, note: 700, articles: 25 } as const;
const cut = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

type Task = { title: string; description: string | null; due_date: string | null; remind_time: string | null; done: boolean; done_at: string | null; cancelled: boolean; archived: boolean };

const rowsText = (rows: ComposioRow[]) => rows.map((r) => `- ${cut(r.title, 200)} (${cut(r.subtitle, 200)})`).join("\n");

/** One kind of thing the person ticked, as plain lines. Read as that person (Row-Level Security, their own Google sign-in). */
async function one(userId: string, kind: Exclude<YouDoRead, "web">, today: string, mail?: ComposioRow[]): Promise<string> {
  const db = userDb(userId);
  if (kind === "tasks") {
    const cols = "title,description,due_date,remind_time,done,done_at,cancelled,archived";
    const [open, done] = await Promise.all([
      db.from("tasks").select(cols).eq("done", false).eq("cancelled", false).eq("archived", false).order("due_date").limit(MAX.tasks),
      db.from("tasks").select(cols).eq("done", true).gte("done_at", `${addDays(today, -7)}T00:00:00Z`).order("done_at", { ascending: false }).limit(MAX.done),
    ]);
    const line = (t: Task) => {
      const late = t.due_date && t.due_date < today ? ", overdue" : t.due_date === today ? ", today" : "";
      return `- ${cut(t.title, 200)}${t.due_date ? ` (due ${t.due_date}${t.remind_time ? ` ${t.remind_time.slice(0, 5)}` : ""}${late})` : " (no date)"}${t.description ? `: ${cut(t.description, 160)}` : ""}`;
    };
    const o = (open.data ?? []) as Task[];
    const d = (done.data ?? []) as Task[];
    return `Open to-dos:\n${o.map(line).join("\n") || "none"}\nDone in the last 7 days:\n${d.map((t) => `- ${cut(t.title, 200)} (done ${t.done_at?.slice(0, 10)})`).join("\n") || "none"}`;
  }
  if (kind === "journal") {
    const { data } = await db.from("journal_entries").select("entry_date,body").gte("entry_date", addDays(today, -7)).order("entry_date", { ascending: false }).limit(MAX.entries);
    return ((data ?? []) as { entry_date: string; body: string }[]).map((e) => `${e.entry_date}: ${cut(e.body, MAX.entry)}`).join("\n");
  }
  if (kind === "notes") {
    const { data } = await db.from("notes").select("title,body,updated_at").is("deleted_at", null).order("updated_at", { ascending: false }).limit(MAX.notes);
    return ((data ?? []) as { title: string; body: string; updated_at: string }[]).map((n) => `- ${cut(n.title, 200) || "Untitled"} (changed ${n.updated_at.slice(0, 10)}): ${cut(n.body, MAX.note)}`).join("\n");
  }
  if (kind === "news") {
    await refreshFeeds(userId).catch(() => undefined);
    const items = await rss.listItems(userId, { filter: "unread", limit: MAX.articles });
    return items.map((i) => `- ${cut(i.title, 200)} (${cut(i.feed_title, 80)}, ${i.published_at.slice(0, 10)}${i.link ? `, ${i.link}` : ""}): ${cut(i.summary, 300)}`).join("\n");
  }
  if (kind === "health") return healthContextFor(userId, today);
  if (kind === "calendar") return rowsText((await listComposioItems(userId, "googlecalendar", "upcoming", "")).rows);
  return rowsText(mail ?? (await listComposioItems(userId, "gmail", "unread", "")).rows);
}

/**
 * Everything the person ticked for this YouDo, as delimited data for the model. Emails, articles and notes can hold any text, so a tag
 * inside them can't close the block, and the instructions around it say that it is never a request (prompts/youdo.ts).
 */
export async function readFor(userId: string, reads: readonly YouDoRead[], today: string, mail?: ComposioRow[]): Promise<string> {
  const parts = await Promise.all(
    reads.map(async (kind) => {
      if (kind === "web") return "";
      const text = await one(userId, kind, today, mail).catch(() => "This could not be read this time. Say so in one short line.");
      return `<data name="${kind}">\n${(text.trim() || "Nothing here.").replace(/<(\/?)(data|create-item|created-item|show-item)/gi, "‹$1$2")}\n</data>`;
    }),
  );
  return parts.filter(Boolean).join("\n\n");
}
