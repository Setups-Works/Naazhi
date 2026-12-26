import { eventDays, eventTone } from "@untitled/logic";
import type { CalendarEvent, Task } from "@untitled/types";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { GoogleCalendarBanner } from "./GoogleCalendarBanner";
import { useCalendarEvents } from "./queries";
import { useTasks } from "@/features/tasks/queries";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CalendarGrid } from "@/components/ui/DatePicker";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Palette, Radius, Space, Tints, themedStyles } from "@/constants/theme";
import { errorMessage } from "@/lib/api";
import { dayLabel, isoDate, timeOf } from "@/lib/dates";

const EDGES: ("left" | "right")[] = ["left", "right"];

/** Month view with a dot on days that have events or to-dos, and the selected day's agenda underneath. Tap an event to change it, a to-do to open it. */
export function CalendarPage() {
  const eventsQ = useCalendarEvents();
  const tasksQ = useTasks();
  const today = isoDate();
  const [date, setDate] = useState(today);

  const { byDay, tasksByDay } = useMemo(() => {
    const events = new Map<string, CalendarEvent[]>();
    for (const e of eventsQ.data ?? []) for (const d of eventDays(e)) events.set(d, [...(events.get(d) ?? []), e]);
    const tasks = new Map<string, Task[]>();
    for (const t of tasksQ.data ?? []) {
      if (!t.due_date || t.cancelled || t.archived) continue;
      tasks.set(t.due_date, [...(tasks.get(t.due_date) ?? []), t]);
    }
    return { byDay: events, tasksByDay: tasks };
  }, [eventsQ.data, tasksQ.data]);

  const marks = useMemo(() => new Set([...byDay.keys(), ...tasksByDay.keys()]), [byDay, tasksByDay]);
  const events = byDay.get(date) ?? [];
  const tasks = tasksByDay.get(date) ?? [];
  const refreshing = eventsQ.isRefetching || tasksQ.isRefetching;
  const refresh = () => void Promise.all([eventsQ.refetch(), tasksQ.refetch()]);

  const addEvent = () => router.push({ pathname: "/event/[id]", params: { id: "new", date } });

  return (
    <Screen edges={EDGES} onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="Calendar" subtitle="Events and to-dos, day by day" right={<Button title="New event" icon="plus" onPress={addEvent} style={styles.newBtn} />} />
      <GoogleCalendarBanner />

      {eventsQ.isPending ? (
        <LoadingState />
      ) : eventsQ.isError ? (
        <ErrorState message={errorMessage(eventsQ.error)} onRetry={() => void eventsQ.refetch()} />
      ) : (
        <>
          <Card>
            <CalendarGrid value={date} onPick={setDate} marks={marks} />
          </Card>

          <AppText variant="heading" accessibilityRole="header" style={styles.dayTitle}>
            {dayLabel(date, today)}
          </AppText>

          {events.length === 0 && tasks.length === 0 ? (
            <AppText variant="small" color={Palette.fgSubtle}>
              Nothing planned for this day.
            </AppText>
          ) : (
            <View style={styles.list}>
              {events.map((e) => {
                const tone = Tints[eventTone(e.color)];
                return (
                  <Card key={e.id} tone={eventTone(e.color)} onPress={() => router.push({ pathname: "/event/[id]", params: { id: e.id } })} accessibilityLabel={`Event: ${e.title}`}>
                    <View style={styles.row}>
                      <View style={[styles.bar, { backgroundColor: tone.fg }]} />
                      <View style={styles.flex}>
                        <AppText variant="bodyStrong" color={tone.fg}>
                          {e.title}
                        </AppText>
                        <AppText variant="small" color={tone.fg}>
                          {e.all_day ? "All day" : `${timeOf(e.start_at)} – ${timeOf(e.end_at)}`}
                          {e.location ? ` · ${e.location}` : ""}
                        </AppText>
                      </View>
                    </View>
                  </Card>
                );
              })}
              {tasks.map((t) => (
                <Card key={t.id} onPress={() => router.push({ pathname: "/task/[id]", params: { id: t.id } })} accessibilityLabel={`To-do: ${t.title}`}>
                  <View style={styles.row}>
                    <Icon name={t.done ? "circle-check" : "circle"} size={18} color={t.done ? Palette.greenFg : Palette.fgFaint} />
                    <AppText variant="body" style={[styles.flex, t.done ? styles.done : null]}>
                      {t.title}
                    </AppText>
                  </View>
                </Card>
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: { flex: 1 },
  newBtn: { minHeight: 38, paddingHorizontal: 14 },
  dayTitle: { marginTop: Space.xs },
  list: { gap: Space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: Space.md },
  bar: { width: 4, alignSelf: "stretch", borderRadius: Radius.pill },
  done: { textDecorationLine: "line-through", color: Palette.fgSubtle },
}));
