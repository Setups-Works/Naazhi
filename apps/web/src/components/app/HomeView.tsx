"use client";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Icon as FA } from "@/components/ui/Icon";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faArrowRight,
  faBookOpen,
  faComment,
  faFire,
  faHeartPulse,
  faNewspaper,
  faPenToSquare,
  faPlus,
  faUserGroup,
  faCheck,
  faSliders,
} from "@fortawesome/free-solid-svg-icons";
import { fmtDuration, fmtNumber, homeHealth } from "@untitled/logic/health";
import { api } from "../../lib/api/client";
import { qk } from "../../lib/query/keys";
import { useRealtimeInvalidate } from "../../hooks/useRealtimeInvalidate";
import { useTaskActions } from "../../features/tasks/queries";
import { useCalendarEvents } from "../../features/calendar/queries";
import { useArticles, useFeeds } from "../../features/rss/queries";
import { useHealthDays } from "../../features/health/queries";
import { useMyInvites } from "../../features/collaboration";
import { addDays, ago, greeting } from "../../lib/dates";
import { useToday } from "../../hooks/useToday";
import type { Chat, Note, Task } from "../../lib/workspace";
import { fmtTime } from "../../lib/prefs";
import { useHomeLayout, type HomeColumn } from "../../features/home/useHomeLayout";
import DayCard, { dayName } from "../../features/home/DayCard";
import EditHome from "../../features/home/EditHome";
import QuickAdd, { type QuickAddHandle } from "../../features/home/QuickAdd";
import { journalWeek } from "@untitled/logic/journalWeek";
import { recentItems, type RecentKind } from "@untitled/logic/homeRecent";
import InsightsCard from "./InsightsCard";
import HomeTip from "./HomeTip";
import WhatsNewCard from "../../features/whatsNew/WhatsNewCard";
import TrialBanner from "../../features/billing/TrialBanner";

import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

// Stable empty values so a still-loading query doesn't create a new array on every render.

const EMPTY_TASKS: Task[] = [];
const EMPTY_CHATS: Chat[] = [];
const EMPTY_NOTES: Pick<Note, "id" | "title" | "updated_at">[] = [];
const EMPTY_ENTRIES: { id: string; body: string; created_at: string }[] = [];

const KIND: Record<RecentKind, { label: string; icon: IconDefinition; tone: string }> = {
  note: { label: "Note", icon: faPenToSquare, tone: "at-blue" },
  chat: { label: "Chat", icon: faComment, tone: "at-mint" },
  journal: { label: "Journal", icon: faBookOpen, tone: "at-violet" },
};
const FILTERS: { id: RecentKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "note", label: "Notes" },
  { id: "chat", label: "Chats" },
  { id: "journal", label: "Journal" },
];

/** A small card beside the day: a muted icon, the title, quiet text, and a way to the full screen. */
function Panel({ icon, title, href, hint, children }: { icon: IconDefinition; title: string; href: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center gap-2">
        <FA icon={icon} className="w-3.5 text-[13px] text-fg-subtle" />
        <CardTitle className="text-[15px] leading-none tracking-[-0.01em]">{title}</CardTitle>
        {hint && <small className="truncate text-[13px] text-fg-subtle max-[560px]:hidden">{hint}</small>}
        <Link href={href} aria-label={`Open ${title}`} className="ap-icon ml-auto size-7 text-fg-subtle">
          <FA icon={faArrowRight} className="text-[12px]" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">{children}</CardContent>
    </Card>
  );
}

export default function HomeView({ name }: { name: string }) {
  const sb = useMemo(api, []);
  const qc = useQueryClient();
  const today = useToday();
  const [err, setErr] = useState("");
  const composer = useRef<QuickAddHandle>(null);
  // The day looked at in the day card. Null follows today, also past midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && picked > today ? picked : today;
  const [editing, setEditing] = useState(false);
  const [recentFilter, setRecentFilter] = useState<RecentKind | "all">("all");

  // Each card is its own query: cached, refreshed on focus, and kept in sync with the To-do page
  // (tasks share the ["tasks"] key prefix, so a mutation anywhere updates every screen).
  const tasksQ = useQuery({
    queryKey: qk.tasks.home(today),
    queryFn: async () => {
      const { data, error } = await sb
        .from("tasks")
        .select("id,title,description,priority,list_id,due_date,done,done_at,cancelled,archived,recurrence,remind_time,parent_id,created_at")
        // Sub-tasks belong under their to-do, as on the To-do page.
        .is("parent_id", null)
        .or(`done.eq.false,due_date.eq.${today}`)
        .eq("cancelled", false)
        .eq("archived", false)
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(500);
      if (error) throw error;
      return data as Task[];
    },
  });
  const entriesQ = useQuery({
    queryKey: qk.journal.home(today),
    queryFn: async () => {
      const { data, error } = await sb
        .from("journal_entries")
        .select("id,body,created_at")
        .eq("entry_date", today)
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data as { id: string; body: string; created_at: string }[];
    },
  });
  const chatsQ = useQuery({
    queryKey: qk.chats.recent,
    queryFn: async () => {
      const { data, error } = await sb.from("chats").select("id,title,updated_at").order("updated_at", { ascending: false }).limit(6);
      if (error) throw error;
      return data as Chat[];
    },
  });
  const notesQ = useQuery({
    queryKey: qk.notes.home,
    queryFn: async () => {
      const { data, error } = await sb.from("notes").select("id,title,updated_at").is("deleted_at", null).order("updated_at", { ascending: false }).limit(6);
      if (error) throw error;
      return data as Pick<Note, "id" | "title" | "updated_at">[];
    },
  });
  // Which of the last seven days have an entry (the journal strip). Dates only, never the text.
  const weekQ = useQuery({
    queryKey: qk.journal.week(today),
    queryFn: async () => {
      const { data, error } = await sb.from("journal_entries").select("entry_date").gte("entry_date", addDays(today, -60)).limit(2000);
      if (error) throw error;
      return (data ?? []).map((r) => r.entry_date as string);
    },
  });
  const calendarQ = useCalendarEvents();
  const feedsQ = useFeeds();
  const articlesQ = useArticles({ filter: "all", q: "" });
  const healthQ = useHealthDays(2);
  const invitesQ = useMyInvites();

  const tasks = tasksQ.data ?? EMPTY_TASKS;
  const entries = entriesQ.data ?? EMPTY_ENTRIES;
  const chats = chatsQ.data ?? EMPTY_CHATS;
  const notes = notesQ.data ?? EMPTY_NOTES;
  const ready = !tasksQ.isPending && !entriesQ.isPending && !chatsQ.isPending;
  const loadFailed = tasksQ.isError || entriesQ.isError || chatsQ.isError;

  useRealtimeInvalidate("tasks", [qk.tasks.all]);
  useRealtimeInvalidate("chats", [qk.chats.all]);
  useRealtimeInvalidate("journal_entries", [qk.journal.all]);
  useRealtimeInvalidate("notes", [qk.notes.all]);

  const taskActions = useTaskActions(setErr, today);

  const addEntryMutation = useMutation({
    mutationFn: async (body: string) => {
      const { error } = await sb.from("journal_entries").insert({ entry_date: today, body });
      if (error) throw error;
    },
    onError: () => setErr("Couldn’t save that entry. Try again."),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.journal.all }),
  });

  const latest = (articlesQ.data?.pages[0]?.items ?? []).slice(0, 4);
  const unread = (feedsQ.data ?? []).reduce((sum, f) => sum + f.unread, 0);
  const health = homeHealth(healthQ.days, today);
  const invites = invitesQ.data?.length ?? 0;

  // Same actions as the To-do page: ticking a task here also updates the To-do page's cache, and repeating tasks schedule their next run.
  const toggle = (t: Task) => taskActions.toggle(t);
  const addTask = (v: string) => taskActions.add({ title: v, description: "", due_date: day, priority: 5, list_id: null, recurrence: null });
  const home = useHomeLayout();
  const first = name.split(" ")[0];
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const recent = recentItems(notes, chats, entries, recentFilter, 5);
  const week = journalWeek(weekQ.data ?? [], today);
  const dayLetter = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
  const quiet = "m-0 flex items-center gap-2 py-1 text-[13.5px] text-fg-subtle";

  const cards: Record<string, ReactNode> = {
    today: <DayCard today={today} day={day} onDay={setPicked} tasks={tasks} events={calendarQ.events} ready={ready} onToggle={toggle} onAdd={() => composer.current?.open("task")} />,
    recent: (
      <Card aria-label="Jump back in" className="gap-0">
        <CardHeader className="flex flex-row flex-wrap items-center gap-x-2 gap-y-3">
          <CardTitle className="text-[15px] leading-none tracking-[-0.01em]">Jump back in</CardTitle>
          <span className="ml-auto flex items-center gap-2">
            <span role="radiogroup" aria-label="Show" className="flex items-center gap-[3px] rounded-ctl bg-hover p-[3px]">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={recentFilter === f.id}
                  onClick={() => setRecentFilter(f.id)}
                  className="h-6 cursor-pointer rounded-tab px-2 text-[12.5px] font-medium text-fg-muted transition-colors duration-(--control) ease-(--ease) hover:text-fg aria-checked:bg-raised aria-checked:text-fg aria-checked:shadow-e1"
                >
                  {f.label}
                </button>
              ))}
            </span>
          </span>
        </CardHeader>
        <CardContent className="pt-0">
          {ready && recent.length === 0 ? (
            <p className={`${quiet} py-4`}>
              {recentFilter === "journal" ? "Nothing written today yet." : recentFilter === "chat" ? "No chats yet." : recentFilter === "note" ? "No notes yet." : "Nothing here yet. Write a note or start a chat."}
            </p>
          ) : (
            <ul className="m-0 list-none p-0">
              {recent.map((r) => (
                <li key={`${r.kind}:${r.id}`}>
                  <Link href={r.href} className="-mx-2 flex items-center gap-3 rounded-r2 px-2 py-2 hover:bg-hover">
                    <span className={`${KIND[r.kind].tone} tint grid size-8 shrink-0 place-items-center rounded-r1 text-[13px]`}>
                      <FA icon={KIND[r.kind].icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] text-fg">{r.title}</span>
                      <span className="block text-[12.5px] text-fg-subtle">{KIND[r.kind].label}</span>
                    </span>
                    <time className="shrink-0 text-[12.5px] text-fg-faint tabular-nums">{r.kind === "journal" ? fmtTime(r.at) : ago(r.at)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2 border-t px-[18px] py-3">
          <Link href="/dashboard/notes?new=1" className="chip">
            <FA icon={faPenToSquare} className="text-[12px]" /> New note
          </Link>
          <Link href="/dashboard/chat?new=1" className="chip">
            <FA icon={faComment} className="text-[12px]" /> New chat
          </Link>
        </CardFooter>
      </Card>
    ),
    journal: (
      <Panel icon={faBookOpen} title="Journal" href="/dashboard/journal">
        <div className="flex items-baseline justify-between gap-3">
          <p className="m-0 flex items-center gap-1.5 text-[13.5px] text-fg-muted">
            {week.streak > 1 ? (
              <>
                <FA icon={faFire} className="text-[12px] text-coral" /> {week.streak}-day streak
              </>
            ) : (
              `${week.days.filter((d) => d.wrote).length} of 7 days`
            )}
          </p>
          <span className="text-[12.5px] text-fg-subtle max-[560px]:hidden">{entries.length ? `${entries.length} today` : "Not yet today"}</span>
        </div>
        <ol className="m-0 mt-3 mb-4 grid list-none grid-cols-7 gap-1.5 p-0" aria-label="The last seven days">
          {week.days.map((d) => (
            <li key={d.date} className="flex flex-col items-center gap-1.5">
              <span className={`text-[11.5px] ${d.today ? "font-semibold text-fg" : "text-fg-subtle"}`} aria-hidden>
                {dayLetter(d.date)}
              </span>
              <span
                title={d.wrote ? "Written" : "Not written"}
                className={`grid aspect-square w-full max-w-8 place-items-center rounded-r1 ${d.wrote ? "bg-fill-dark" : d.today ? "bg-hover shadow-[inset_0_0_0_1.5px_var(--line-3)]" : "bg-hover"}`}
              >
                <span className="sr-only">
                  {new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })}: {d.wrote ? "written" : "not written"}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => composer.current?.open("journal")} className="chip mt-auto w-full cursor-pointer justify-center">
          <FA icon={faPenToSquare} className="text-[12px]" /> {entries.length ? "Add more" : "Write today"}
        </button>
      </Panel>
    ),
    insights: <InsightsCard />,
    reader: (
      <Panel icon={faNewspaper} title="Reader" href="/dashboard/workspace/reader" hint={unread > 0 ? `${unread} unread` : undefined}>
        {articlesQ.isPending ? (
          <p className={quiet}>Loading…</p>
        ) : latest.length === 0 ? (
          <Link href="/dashboard/workspace/reader" className={`${quiet} hover:text-fg`}>
            <FA icon={faPlus} className="text-[11px]" /> Follow a feed to see articles here
          </Link>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {latest.map((a) => (
              <li key={a.id}>
                <Link href="/dashboard/workspace/reader" className="-mx-2 block rounded-r1 px-2 py-2 hover:bg-hover">
                  <span className="line-clamp-2 text-[13.5px] leading-snug text-fg">{a.title}</span>
                  <small className="mt-0.5 block truncate text-[12px] text-fg-subtle">
                    {a.feed_title} · {ago(a.published_at)}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    ),
    health: (
      <Panel icon={faHeartPulse} title="Health" href="/dashboard/health" hint={health?.when}>
        {health ? (
          <dl className="m-0 grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
            <div>
              <dt className="text-[12px] text-fg-subtle">Steps</dt>
              <dd className="m-0 font-serif text-[26px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">{health.day.steps === null ? "–" : fmtNumber(health.day.steps)}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-fg-subtle">Sleep</dt>
              <dd className="m-0 font-serif text-[26px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">
                {health.day.sleep_minutes ? fmtDuration(health.day.sleep_minutes) : "–"}
              </dd>
            </div>
          </dl>
        ) : (
          <p className={quiet}>Connect Health on your phone to see steps and sleep.</p>
        )}
      </Panel>
    ),
  };
  const shown = (col: HomeColumn) => home.layout[col].filter((id) => !home.hidden.includes(id));
  // On a small screen the journal and health tiles share a row when they are next to each other.
  const side = shown("side");
  const pair = Math.abs(side.indexOf("journal") - side.indexOf("health")) === 1 && side.includes("journal") && side.includes("health");
  const column = (col: HomeColumn) => (
    <div className={`grid min-w-0 content-start gap-[18px] max-[900px]:gap-3 ${col === "side" ? "max-[900px]:grid-cols-2" : ""}`}>
      {shown(col).map((id) => (
        <div key={id} className={`min-w-0 ${col === "side" && !(pair && (id === "journal" || id === "health")) ? "max-[900px]:col-span-2" : ""}`}>
          {cards[id]}
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1080px] pb-16 max-[700px]:pb-24">
      <TrialBanner />
      <header className="mt-4 mb-4 max-[700px]:mt-1">
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[14px] text-fg-subtle">{date}</p>
            <h1 className="m-0 mt-1 font-serif text-[clamp(27px,3.6vw,38px)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">
              {greeting()}
              {first ? `, ${first}` : ""}
            </h1>
          </div>
          <button type="button" aria-pressed={editing} onClick={() => setEditing((v) => !v)} className={editing ? "btn btn-primary btn-sm" : "chip cursor-pointer"}>
            <FA icon={editing ? faCheck : faSliders} className="text-[12px]" /> {editing ? "Done" : <span>Edit<span className="max-[560px]:sr-only"> Home</span></span>}
          </button>
        </div>
        {!editing && (
          <div className="mt-5">
            <QuickAdd ref={composer} today={today} forDay={day === today ? "" : dayName(day, today).replace("Tomorrow", "tomorrow")} onTask={addTask} onJournal={(body) => addEntryMutation.mutate(body)} disabled={!ready} />
          </div>
        )}
      </header>

      {!editing && <WhatsNewCard />}
      {!editing && invites > 0 && (
        <Link href="/dashboard/journal/collaborate" className="mt-3 flex items-center gap-2.5 rounded-r2 bg-hover px-3 py-2.5 text-[13.5px] text-fg hover:bg-press">
          <FA icon={faUserGroup} className="text-[13px] text-fg-subtle" />
          <span className="flex-1">
            {invites} shared journal {invites === 1 ? "invitation is" : "invitations are"} waiting for your answer
          </span>
          <FA icon={faArrowRight} className="text-[12px] text-fg-subtle" />
        </Link>
      )}

      {(err || loadFailed) && (
        <p className="form-err" role="alert">
          {err || "Couldn’t load your workspace. Make sure the database migration has been applied."}
        </p>
      )}

      {editing ? (
        <EditHome home={home} />
      ) : (
        <>
          <div className="mt-3 grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-[18px] max-[900px]:grid-cols-1 max-[900px]:gap-3">
            {column("main")}
            {column("side")}
          </div>
          <HomeTip />
        </>
      )}
    </div>
  );
}
