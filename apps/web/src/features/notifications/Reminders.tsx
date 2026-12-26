"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clockLabel, inQuietHours, planReminders, remindAt, SNOOZE_MINUTES, type Reminder, type ReminderSettings } from "@untitled/logic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Icon as FA } from "@/components/ui/Icon";
import { faBell, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useToday } from "../../hooks/useToday";
import { api } from "../../lib/api/client";
import { addDays } from "../../lib/dates";
import { publicPath } from "../../lib/hosts";
import { qk } from "../../lib/query/keys";
import { useCalendarEvents } from "../calendar/queries";
import { useTaskActions, useTasks } from "../tasks/queries";
import { claim, readReminderState, setAside } from "./reminderStore";

const TICK_MS = 15_000;
const REPLAN_MS = 5 * 60_000;
/** A reminder this late is still worth showing (a background tab's timers run about once a minute). */
const LATE_MS = 2 * 60_000;
/** How long the card of a timed to-do stays for someone who comes back to the page. */
const CARD_MS = 60 * 60_000;
const MAX_CARDS = 3;
const NO_DAYS: string[] = [];

const pathOf = (r: Pick<Reminder, "kind" | "taskId">) =>
  r.kind === "event" ? "/dashboard/calendar" : r.kind === "journal" ? "/dashboard/journal" : r.taskId ? `/dashboard/todo?task=${r.taskId}` : "/dashboard/todo";

/**
 * Reminders on the web and in the desktop app, from the same plan the phone makes.
 *  - Desktop: the plan goes to the shell, which shows system notifications even with the window closed.
 *  - Browser: notifications while Naazhi is open, when the person turned them on and the browser allows them.
 *  - Both: a to-do whose set time has come gets a card on the page, to finish it or be reminded again in a few minutes.
 */
export default function Reminders({ enabled, settings }: { enabled: boolean; settings: ReminderSettings }) {
  const router = useRouter();
  const qc = useQueryClient();
  const sb = useMemo(api, []);
  const today = useToday();
  const { tasks } = useTasks();
  const { events } = useCalendarEvents();
  const [now, setNow] = useState(0); // 0 until mounted, so the server and the first paint agree
  const [error, setError] = useState("");
  const { toggle } = useTaskActions(setError, today);

  const daysQ = useQuery({
    queryKey: qk.journal.recentDays,
    enabled: settings.journalOnComputer,
    queryFn: async () => {
      const { data, error: e } = await sb.from("journal_entries").select("entry_date").gte("entry_date", addDays(today, -60)).order("entry_date", { ascending: false }).limit(2000);
      if (e) throw e;
      return (data as { entry_date: string }[]).map((x) => x.entry_date);
    },
  });
  const entryDates = daysQ.data ?? NO_DAYS;
  const journal = settings.journalOnComputer && daysQ.isSuccess;

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const a = window.setInterval(tick, TICK_MS);
    // Picks up what was added on another device.
    const b = window.setInterval(() => {
      void qc.invalidateQueries({ queryKey: qk.tasks.list });
      void qc.invalidateQueries({ queryKey: qk.calendar.events });
    }, REPLAN_MS);
    window.addEventListener("storage", tick);
    return () => {
      window.clearInterval(a);
      window.clearInterval(b);
      window.removeEventListener("storage", tick);
    };
  }, [qc]);

  // Planned from the start of today, so a page opened at ten still gives the eight o'clock summary.
  const plan = useMemo(() => {
    const [y, m, d] = today.split("-").map(Number);
    return planReminders({ now: new Date(y!, m! - 1, d!).getTime() - 1, tasks, entryDates, events, on: { tasks: true, journal, events: true }, settings, days: 7, max: 300 });
  }, [today, tasks, events, entryDates, journal, settings]);

  // To-dos with a set time that has come: until they are finished, dismissed, or an hour has passed.
  const state = now ? readReminderState() : {};
  const cards = now
    ? tasks
        .filter((t) => !t.done && !t.cancelled && !t.archived)
        .flatMap((t) => {
          const at = remindAt(t);
          if (at === null) return [];
          const id = `card:${t.id}:${at}`;
          const until = state[id]?.until;
          const from = until === undefined ? at : until;
          return until !== 0 && from <= now && now - from < CARD_MS ? [{ id, task: t, from, snoozed: until !== undefined }] : [];
        })
        .sort((a, b) => b.from - a.from)
    : [];

  useEffect(() => {
    const desktop = window.naazhiDesktop;
    if (!desktop) return;
    const coming = plan.filter((r) => r.at > Date.now()).slice(0, 200);
    desktop.setReminders(coming.map((r) => ({ id: r.id.slice(0, 100), at: r.at, title: r.title, body: r.body, path: pathOf(r) })));
  }, [plan]);

  // Shown once, by whichever tab gets there first.
  const again = cards.filter((c) => c.snoozed).map((c) => ({ key: `${c.id}:${c.from}`, title: c.task.title, body: "Reminding you again", path: pathOf({ kind: "tasks", taskId: c.task.id }) }));
  const againKey = again.map((a) => a.key).join("|");
  useEffect(() => {
    if (!now) return;
    const desktop = window.naazhiDesktop;
    for (const a of again) if ((desktop || allowed(enabled)) && claim(a.key)) show(a.key, a.title, a.body, a.path);
    if (desktop || !allowed(enabled)) return;
    for (const r of plan) {
      if (r.at > now) break;
      const summary = r.id === `summary:${today}`;
      if (summary ? inQuietHours(now, settings) : now - r.at > LATE_MS) continue;
      if (claim(r.id)) show(r.id, r.title, r.body, pathOf(r));
    }

    function show(id: string, title: string, body: string, path: string) {
      if (desktop) return desktop.notify({ id: id.slice(0, 100), title, body, path });
      try {
        const n = new Notification(title, { body, tag: id });
        n.onclick = () => {
          window.focus();
          router.push(publicPath(path));
          n.close();
        };
      } catch {
        /* some phone browsers only allow notifications from a service worker; the card on the page still shows */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` is rebuilt every render; its key says when it changed
  }, [now, plan, againKey, enabled, settings, today]);

  const aside = (id: string, until: number) => {
    setAside(id, until);
    setNow(Date.now());
  };

  if (!cards.length && !error) return null;
  return (
    <section aria-label="Reminders" className="fixed right-4 top-16 z-40 grid w-[340px] max-w-[calc(100vw-32px)] gap-2.5">
      {error && (
        <p className="form-err m-0" role="alert">
          {error}
        </p>
      )}
      {cards.slice(0, MAX_CARDS).map(({ id, task }) => (
        <div key={id} role="status" className="rounded-r3 border bg-raised p-3.5 shadow-e3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-ctl bg-hover text-[13px] text-ink-2" aria-hidden>
              <FA icon={faBell} />
            </span>
            <div className="min-w-0 flex-1">
              <button type="button" className="block w-full text-left text-[15px] font-semibold [overflow-wrap:anywhere] hover:underline" onClick={() => router.push(publicPath(`/dashboard/todo?task=${task.id}`))}>
                {task.title}
              </button>
              <p className="m-0 mt-0.5 text-[13px] text-ink-3">Due at {clockLabel(task.remind_time!)}</p>
            </div>
            <button type="button" className="ne-btn" aria-label={`Dismiss reminder “${task.title}”`} onClick={() => aside(id, 0)}>
              <FA icon={faXmark} />
            </button>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void toggle(task)}>
              Mark done
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => aside(id, Date.now() + SNOOZE_MINUTES * 60_000)}>
              Snooze {SNOOZE_MINUTES} min
            </button>
          </div>
        </div>
      ))}
      {cards.length > MAX_CARDS && <p className="m-0 text-right text-[13px] text-ink-3">and {cards.length - MAX_CARDS} more</p>}
    </section>
  );
}

const allowed = (enabled: boolean) => enabled && typeof Notification !== "undefined" && Notification.permission === "granted";
