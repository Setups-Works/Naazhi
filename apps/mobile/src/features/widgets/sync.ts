import { completeTask, createWidgetsApi, moveTask } from "@untitled/api-client";
import { Platform } from "react-native";

import { LEAVE_MIN_MS, SYNC_MIN_MS } from "./constants";
import { drainTaps, pushWidgets } from "./push";
import { NO_TAPS, readHome, SIGNED_OUT, writeHome, type HomeData, type Taps } from "./store";
import { api } from "@/lib/api";
import { isoDate } from "@/lib/dates";

const widgetsApi = createWidgetsApi(api);

let lastRun = 0;
let lastSignature = "";
let running: Promise<boolean> | null = null;
let again = false;

/** What the widgets would show; the day is part of it, as "Today" means another day tomorrow. */
const signatureOf = (d: HomeData) => JSON.stringify([isoDate(), d]);

/** Keeps the data and draws it. When nothing visible changed the widgets are left alone. */
async function deliver(data: HomeData, force: boolean) {
  const signature = signatureOf(data);
  if (!force && signature === lastSignature) return;
  lastSignature = signature;
  await writeHome(data);
  await pushWidgets(data);
}

const some = (t: Taps) => t.ticked.length > 0 || Object.keys(t.moved).length > 0;

/** Saves what was tapped on a widget. What could not be saved comes back, to be tried again. */
async function saveTaps({ ticked, moved }: Taps): Promise<Taps> {
  const failed = async (work: Promise<unknown>) => {
    try {
      await work;
      return false;
    } catch (e) {
      // Gone for good (deleted elsewhere) is not worth another try; anything else is.
      return !(typeof e === "object" && e && "status" in e && e.status === 404);
    }
  };
  // One that was put off and then ticked is done: its day no longer matters.
  const days = Object.entries(moved).filter(([id]) => !ticked.includes(id));
  const [ticks, moves] = await Promise.all([
    Promise.all(ticked.map((id) => failed(completeTask(api, id, { done: true, today: isoDate() })))),
    Promise.all(days.map(([id, day]) => failed(moveTask(api, id, day)))),
  ]);
  return { ticked: ticked.filter((_, i) => ticks[i]), moved: Object.fromEntries(days.filter((_, i) => moves[i])) };
}

/** True when something tapped on a widget was saved. */
async function run(force: boolean): Promise<boolean> {
  const before = await readHome();
  const drained = await drainTaps();
  // An iPhone widget only holds what was tapped, so it is saved here. Android saves each tap itself: sending it again could undo a change
  // made in the app since.
  const taps: Taps = Platform.OS === "android" ? NO_TAPS : { ticked: [...new Set([...before.ticked, ...drained.ticked])], moved: { ...before.moved, ...drained.moved } };
  const waiting = await saveTaps(taps);
  // Should the server not answer below, what was just saved still shows.
  const done = taps.ticked.filter((id) => !waiting.ticked.includes(id));
  const day = (id: string) => (waiting.moved[id] ? undefined : taps.moved[id]);
  let feeds =
    before.feeds?.map((f) => ({
      ...f,
      blocks: f.blocks.map((b) => (b.source === "tasks" ? { ...b, rows: b.rows.filter((r) => !done.includes(r.id)).map((r) => ({ ...r, day: day(r.id) ?? r.day })) } : b)),
    })) ?? null;
  let fresh = true;
  try {
    feeds = await widgetsApi.home(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    // Offline, or a server hiccup: the last answer still says what is coming, and it moves on with the clock.
    fresh = false;
  }
  // Android may have saved another tap in the meantime, or its last answer is still the old one: those stay marked.
  const after = await readHome();
  const old = fresh ? before : SIGNED_OUT;
  const since: Taps =
    Platform.OS === "android"
      ? { ticked: after.ticked.filter((id) => !old.ticked.includes(id)), moved: Object.fromEntries(Object.entries(after.moved).filter(([id, d]) => old.moved[id] !== d)) }
      : NO_TAPS;
  await deliver({ signedIn: true, feeds, ticked: [...new Set([...waiting.ticked, ...since.ticked])], moved: { ...waiting.moved, ...since.moved } }, force || some(drained));
  return done.length > 0 || Object.keys(taps.moved).length > Object.keys(waiting.moved).length;
}

/**
 * Refreshes the home-screen widgets from the API, one run at a time. Skipped when the last run was recent and nothing was tapped on one,
 * unless `force`: then something was just changed, and a run already under way is followed by another so the change is in it. True when
 * something tapped on a widget was saved, so the app's own lists are read again.
 */
export function syncWidgets({ force = false, leaving = false }: { force?: boolean; leaving?: boolean } = {}): Promise<boolean> {
  if (running) {
    again ||= force;
    return running;
  }
  const recent = !force && Date.now() - lastRun < (leaving ? LEAVE_MIN_MS : SYNC_MIN_MS);
  running = (async () => {
    try {
      // What was tapped on a widget is saved however recent the last run was.
      if (recent && !some(await drainTaps()) && !again) return false;
      let saved = false;
      do {
        again = false;
        lastRun = Date.now();
        saved = (await run(force)) || saved;
      } while (again);
      return saved;
    } finally {
      running = null;
    }
  })();
  return running;
}

/** After signing out the widgets stop showing anything personal and ask to sign in. */
export async function clearWidgets() {
  await running?.catch(() => undefined);
  lastRun = 0;
  await deliver(SIGNED_OUT, true);
}
