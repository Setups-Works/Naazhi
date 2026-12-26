import { ago, fmtDuration, fmtNumber, homeHealth, rssAge } from "@untitled/logic";
import { recentItems, type RecentItem, type RecentKind } from "@untitled/logic/homeRecent";
import { journalWeek } from "@untitled/logic/journalWeek";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { GlassPill } from "@/components/ui/GlassPill";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Screen } from "@/components/ui/Screen";
import type { TextInputHandle } from "@/types/native";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { useBilling } from "@/features/billing/queries";
import { TrialBanner } from "@/features/billing/TrialBanner";
import { useCalendarEvents } from "@/features/calendar/queries";
import { useChats } from "@/features/chat/queries";
import { useHealthDays } from "@/features/health/queries";
import { useJournal, useJournalActions } from "@/features/journal/queries";
import { useNotes } from "@/features/notes/queries";
import { useInbox } from "@/features/notifications/queries";
import { useArticles, useFeeds } from "@/features/rss/queries";
import { useTaskActions, useTasks } from "@/features/tasks/queries";
import { useToggleTask } from "@/features/tasks/useToggleTask";
import { errorMessage } from "@/lib/api";
import { greeting, longDate } from "@/lib/dates";
import { useLayout } from "@/lib/layout";
import { useToday } from "@/lib/useToday";
import { useAppState, useAuth } from "@/providers/AppState";
import { DayCard, dayName } from "./DayCard";
import { EditHome } from "./EditHome";
import { HomeNotices } from "./HomeNotices";
import { HomePanel, PanelEmpty } from "./HomePanel";
import { PersonalityInsightsCard } from "./PersonalityInsightsCard";
import { QuickAdd, type QuickMode } from "./QuickAdd";
import { HOME_COLUMNS, useHomeOrder } from "./useHomeOrder";
import { WhatsNewCard } from "./WhatsNewCard";

const RECENT: { id: RecentKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "note", label: "Notes" },
  { id: "chat", label: "Chats" },
  { id: "journal", label: "Journal" },
];
const KIND: Record<RecentKind, { icon: IconName; label: string }> = {
  note: { icon: "pen-to-square", label: "Note" },
  chat: { icon: "comments", label: "Chat" },
  journal: { icon: "book-open", label: "Journal" },
};
function openRecent(item: RecentItem) {
  if (item.kind === "note") router.push({ pathname: "/note/[id]", params: { id: item.id } });
  else if (item.kind === "chat") router.navigate({ pathname: "/chat", params: { chat: item.id } });
  else router.push({ pathname: "/journal/[id]", params: { id: item.id } });
}

/** The web Home with the same parts: one field for everything, the day, what you had open, and small tiles for the rest. "Edit" moves and hides them. */
export function HomeScreen() {
  const { user } = useAppState();
  const auth = useAuth();
  const today = useToday();
  const tasksQ = useTasks();
  const journalQ = useJournal();
  const notesQ = useNotes();
  const toggle = useToggleTask();
  const [arrangement, saveArrangement] = useHomeOrder();
  const [editing, setEditing] = useState(false);
  const layout = useLayout();
  const billingQ = useBilling();
  const unreadCount = useInbox().data?.unread ?? 0;
  const chatsQ = useChats();
  const calendarQ = useCalendarEvents();
  const feedsQ = useFeeds();
  const articlesQ = useArticles({ filter: "all", q: "" });
  const healthQ = useHealthDays();
  const { add: addTask } = useTaskActions(today);
  const { create: createEntry } = useJournalActions();
  const quickInput = useRef<TextInputHandle>(null);
  const [mode, setMode] = useState<QuickMode>("task");
  // Counts the jumps to the text field, so each one brings the page back to the top where the field is.
  const [jumps, setJumps] = useState(0);
  // The day looked at in the day card. Null follows today, also past midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && picked > today ? picked : today;
  const [recentFilter, setRecentFilter] = useState<RecentKind | "all">("all");
  const [refreshing, setRefreshing] = useState(false);
  const [avatarCookie, setAvatarCookie] = useState<string | null>(null);
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void auth
      .getCookie()
      .then((cookie) => {
        if (active) setAvatarCookie(cookie);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [auth]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([tasksQ.refetch(), journalQ.refetch(), notesQ.refetch(), chatsQ.refetch(), feedsQ.refetch(), articlesQ.refetch(), healthQ.refetch(), calendarQ.refetch()]);
    } finally {
      setRefreshing(false);
    }
  }, [tasksQ, journalQ, notesQ, chatsQ, feedsQ, articlesQ, healthQ, calendarQ]);

  const first = user?.name.trim().split(/\s+/)[0] ?? "";
  const header = (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <AppText variant="small" color={Palette.fgSubtle}>
          {longDate()}
        </AppText>
        <AppText variant="title" accessibilityRole="header" style={styles.greeting}>
          {greeting()}
          {first ? `, ${first}` : ""}
        </AppText>
      </View>
      <GlassPill
        accessibilityRole="button"
        accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        hitSlop={8}
        onPress={() => router.push("/notifications")}
        style={styles.bell}
      >
        <Icon name="bell" size={16} color={Palette.fgMuted} />
        {unreadCount ? <View style={styles.bellDot} /> : null}
      </GlassPill>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        hitSlop={8}
        onPress={() => router.push("/profile")}
        style={({ pressed }) => [styles.avatar, pressed ? styles.pressed : null]}
      >
        {user?.image && failedAvatar !== user.image ? (
          <Image
            source={{ uri: user.image, ...(avatarCookie ? { headers: { Cookie: avatarCookie } } : {}) }}
            style={styles.avatarImage}
            contentFit="cover"
            transition={150}
            onError={() => setFailedAvatar(user.image ?? null)}
            accessibilityLabel={`${user.name || "User"} profile photo`}
          />
        ) : (
          <AppText variant="bodyStrong" color={Palette.onDark}>
            {(user?.name || "?").trim().charAt(0).toUpperCase()}
          </AppText>
        )}
      </Pressable>
    </View>
  );
  if (tasksQ.isPending || journalQ.isPending || notesQ.isPending)
    return (
      <Screen>
        {header}
        <LoadingState />
      </Screen>
    );

  if (tasksQ.isError || journalQ.isError || notesQ.isError)
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        {header}
        <ErrorState message={errorMessage(tasksQ.error ?? journalQ.error ?? notesQ.error)} onRetry={() => void refresh()} />
      </Screen>
    );

  const tasks = tasksQ.data;
  const entries = journalQ.data;
  const wroteToday = entries.some((entry) => entry.entry_date === today);
  const week = journalWeek(entries.map((entry) => entry.entry_date), today);
  const recent = recentItems(notesQ.data, chatsQ.data ?? [], entries, recentFilter, 5);
  const articles = (articlesQ.data?.pages[0]?.items ?? []).slice(0, 3);
  const unread = (feedsQ.data ?? []).reduce((sum, feed) => sum + feed.unread, 0);
  const health = homeHealth(healthQ.data ?? [], today);
  const write = (next: QuickMode) => {
    setMode(next);
    setJumps((n) => n + 1);
    quickInput.current?.focus();
  };

  const sections: Record<string, ReactNode> = {
    today: <DayCard today={today} day={day} onDay={setPicked} tasks={tasks} events={calendarQ.data ?? []} onToggle={toggle} onAdd={() => write("task")} />,
    recent: (
      <HomePanel icon="clock" title="Jump back in">
        <View accessibilityRole="radiogroup" accessibilityLabel="Show" style={styles.filters}>
          {RECENT.map((f) => (
            <Pressable key={f.id} accessibilityRole="radio" accessibilityState={{ checked: f.id === recentFilter }} hitSlop={4} onPress={() => setRecentFilter(f.id)} style={[styles.filter, f.id === recentFilter ? styles.filterOn : null]}>
              <AppText variant="small" color={f.id === recentFilter ? Palette.fg : Palette.fgMuted}>
                {f.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        {recent.length ? (
          <View>
            {recent.map((item) => (
              <Pressable key={`${item.kind}:${item.id}`} accessibilityRole="button" accessibilityLabel={`${KIND[item.kind].label}: ${item.title}`} onPress={() => openRecent(item)} style={({ pressed }) => [styles.listRow, pressed ? styles.pressed : null]}>
                <Icon name={KIND[item.kind].icon} size={14} color={Palette.fgSubtle} />
                <AppText variant="body" numberOfLines={1} style={styles.flex}>
                  {item.title}
                </AppText>
                <AppText variant="small" color={Palette.fgSubtle}>
                  {ago(item.at)}
                </AppText>
              </Pressable>
            ))}
          </View>
        ) : (
          <PanelEmpty>Nothing here yet. What you write shows up here.</PanelEmpty>
        )}
        <View style={styles.actions}>
          <Button title="New note" kind="secondary" onPress={() => router.push({ pathname: "/note/[id]", params: { id: "new" } })} style={styles.action} />
          <Button title="New chat" kind="secondary" onPress={() => write("ask")} style={styles.action} />
        </View>
      </HomePanel>
    ),
    journal: (
      <HomePanel icon="book-open" title="Journal" onOpen={() => router.navigate("/journal")} fill>
        <AppText variant="small" color={Palette.fgMuted}>
          {week.streak > 1 ? `${week.streak} days in a row` : `${week.days.filter((d) => d.wrote).length} of 7 days`}
        </AppText>
        <View accessible accessibilityLabel={`You wrote on ${week.days.filter((d) => d.wrote).length} of the last 7 days`} style={styles.week}>
          {week.days.map((d) => (
            <View key={d.date} style={styles.weekDay}>
              <AppText variant="label" color={d.today ? Palette.fg : Palette.fgSubtle}>
                {new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" })}
              </AppText>
              <View style={[styles.weekDot, d.today ? styles.weekToday : null, d.wrote ? styles.weekWrote : null]} />
            </View>
          ))}
        </View>
        <Button title={wroteToday ? "Add more" : "Write today"} kind="secondary" onPress={() => write("journal")} style={styles.tileButton} />
      </HomePanel>
    ),
    health: (
      <HomePanel icon="heart-pulse" title="Health" onOpen={() => router.push("/health")} fill>
        {health ? (
          <View style={styles.stats}>
            <View>
              <AppText variant="small" color={Palette.fgSubtle}>
                Steps {health.when}
              </AppText>
              <AppText variant="heading">{health.day.steps === null ? "–" : fmtNumber(health.day.steps)}</AppText>
            </View>
            <View>
              <AppText variant="small" color={Palette.fgSubtle}>
                Sleep
              </AppText>
              <AppText variant="heading">{health.day.sleep_minutes ? fmtDuration(health.day.sleep_minutes) : "–"}</AppText>
            </View>
          </View>
        ) : (
          <PanelEmpty>Open Health to see your steps and sleep.</PanelEmpty>
        )}
      </HomePanel>
    ),
    reader: (
      <HomePanel icon="newspaper" title="Reader" hint={unread > 0 ? `${unread} unread` : undefined} onOpen={() => router.navigate("/workspace")}>
        {articlesQ.isPending ? (
          <PanelEmpty>Loading…</PanelEmpty>
        ) : articles.length ? (
          articles.map((article) => (
            <Pressable key={article.id} accessibilityRole="button" accessibilityLabel={`Open article: ${article.title}`} onPress={() => router.push({ pathname: "/reader/[id]", params: { id: article.id } })} style={({ pressed }) => [styles.article, pressed ? styles.pressed : null]}>
              <AppText variant="body" numberOfLines={2}>
                {article.title}
              </AppText>
              <AppText variant="small" color={Palette.fgSubtle} numberOfLines={1}>
                {article.feed_title} · {rssAge(article.published_at)}
              </AppText>
            </Pressable>
          ))
        ) : (
          <PanelEmpty>Follow a feed in the Reader to see articles here.</PanelEmpty>
        )}
      </HomePanel>
    ),
    insights: <PersonalityInsightsCard />,
  };

  const shown = arrangement.order.filter((id) => !arrangement.hidden.includes(id));
  // On a phone the journal and health tiles share a row when they are next to each other.
  const render = (ids: string[], pairs: boolean) => {
    const out: ReactNode[] = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]!;
      const next = ids[i + 1];
      if (pairs && next && [id, next].every((x) => x === "journal" || x === "health")) {
        out.push(
          <View key="tiles" style={styles.tiles}>
            <View style={styles.flex}>{sections[id]}</View>
            <View style={styles.flex}>{sections[next]}</View>
          </View>,
        );
        i++;
      } else out.push(<View key={id}>{sections[id]}</View>);
    }
    return out;
  };
  const inColumn = (column: readonly string[]) => shown.filter((id) => column.includes(id));

  return (
    <Screen onRefresh={refresh} refreshing={refreshing} wide page={`${editing}:${jumps}`}>
      {header}
      {editing ? (
        <EditHome arrangement={arrangement} onChange={saveArrangement} />
      ) : (
        <>
          <HomeNotices part="announcements" />
          <QuickAdd
            input={quickInput}
            mode={mode}
            onMode={setMode}
            forDay={day === today ? "" : dayName(day, today).replace("Tomorrow", "tomorrow")}
            onTask={(title, failed) => addTask.mutate({ title, description: "", due_date: day, priority: 5, list_id: null, recurrence: null }, { onError: failed })}
            onJournal={(body, failed) => createEntry.mutate({ entry_date: today, body }, { onError: failed })}
          />
          <WhatsNewCard />
          {/* Only until a plan is chosen. */}
          {billingQ.data && !billingQ.data.plan ? <TrialBanner /> : null}
          {layout.columns === 2 ? (
            <View style={styles.columns}>
              <View style={styles.mainColumn}>{render(inColumn(HOME_COLUMNS.main), false)}</View>
              <View style={styles.sideColumn}>{render(inColumn(HOME_COLUMNS.side), false)}</View>
            </View>
          ) : (
            <View style={styles.list}>{render(shown, true)}</View>
          )}
          <HomeNotices part="tip" />
        </>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={editing ? "Done editing Home" : "Edit Home"} onPress={() => setEditing((v) => !v)} style={[styles.edit, editing ? styles.editOn : null]}>
        <Icon name={editing ? "check" : "sliders"} size={13} color={editing ? Palette.onDark : Palette.fgMuted} />
        <AppText variant="small" color={editing ? Palette.onDark : Palette.fgMuted}>
          {editing ? "Done" : "Edit Home"}
        </AppText>
      </Pressable>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Space.sm, paddingTop: Space.xs },
  // minWidth 0 lets this column shrink beside the bell and avatar.
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  greeting: { fontSize: 26, lineHeight: 31, letterSpacing: -0.6 },
  filters: { flexDirection: "row", gap: 4 },
  filter: { minHeight: 34, justifyContent: "center", paddingHorizontal: 12, borderRadius: Radius.r2 },
  filterOn: { backgroundColor: Palette.surfaceMuted },
  listRow: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: Space.md },
  actions: { flexDirection: "row", gap: Space.sm },
  action: { flex: 1, minHeight: 42 },
  article: { paddingVertical: Space.xs, gap: 2 },
  stats: { gap: Space.sm },
  week: { flexDirection: "row", justifyContent: "space-between" },
  weekDay: { alignItems: "center", gap: 5 },
  weekDot: { width: 14, height: 14, borderRadius: Radius.pill, backgroundColor: Palette.surfaceMuted },
  weekToday: { borderWidth: 1.5, borderColor: Palette.fgSubtle },
  weekWrote: { backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  tileButton: { minHeight: 40, marginTop: "auto" },
  tiles: { flexDirection: "row", gap: Space.md },
  list: { gap: Space.md },
  columns: { flexDirection: "row", alignItems: "flex-start", gap: Space.lg },
  mainColumn: { flex: 1.6, gap: Space.lg },
  sideColumn: { flex: 1, gap: Space.lg },
  edit: { alignSelf: "center", marginBottom: Space.xl, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 16, borderRadius: Radius.r2 },
  editOn: { backgroundColor: Palette.fillDark },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: Radius.pill,
    backgroundColor: Palette.fillDark,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: "100%", height: "100%", borderRadius: Radius.pill },
  bell: {
    width: 42,
    height: 42,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Palette.glassHi,
    borderWidth: 1,
    borderColor: Palette.glassRing,
  },
  bellDot: { position: "absolute", top: Space.sm, right: Space.sm, width: Space.sm, height: Space.sm, borderRadius: Radius.pill, backgroundColor: Palette.rec },
  pressed: { opacity: 0.72 },
}));
