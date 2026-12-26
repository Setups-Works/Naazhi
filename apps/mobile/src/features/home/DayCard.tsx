import type { CalendarEvent, Task } from "@untitled/types";
import { dayRows, daysAhead, lateTasks, type DayRow } from "@untitled/logic/homeDay";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { addDays, timeOf } from "@/lib/dates";

const noon = (iso: string) => new Date(`${iso}T12:00:00`);
/** "Today", "Tomorrow" or "Wednesday". */
export const dayName = (iso: string, today: string) => (iso === today ? "Today" : iso === addDays(today, 1) ? "Tomorrow" : noon(iso).toLocaleDateString(undefined, { weekday: "long" }));
const openTask = (id: string) => router.push({ pathname: "/task/[id]", params: { id } });

function Tick({ task, onToggle }: { task: Task; onToggle: (t: Task) => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: task.done }} accessibilityLabel={`Mark “${task.title}” ${task.done ? "not done" : "done"}`} onPress={() => onToggle(task)} style={styles.tick}>
      <View style={[styles.circle, task.done ? styles.circleOn : null]}>{task.done ? <Icon name="check" size={12} color={Palette.onDark} /> : null}</View>
    </Pressable>
  );
}

function Row({ row, day, first, onToggle }: { row: DayRow<CalendarEvent, Task>; day: string; first: boolean; onToggle: (t: Task) => void }) {
  const title = row.kind === "event" ? row.event.title : row.task.title;
  return (
    <View style={[styles.row, first ? null : styles.line]}>
      <AppText variant="small" color={Palette.fgSubtle} style={styles.time}>
        {row.at ? timeOf(`${day}T${row.at}:00`) : row.kind === "event" ? "All day" : ""}
      </AppText>
      {row.kind === "task" ? (
        <Tick task={row.task} onToggle={onToggle} />
      ) : (
        <View style={styles.tick}>
          <View style={[styles.bar, row.over ? styles.barOver : null]} />
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={() => (row.kind === "task" ? openTask(row.id) : router.navigate("/workspace"))} style={styles.title}>
        <AppText variant="body" color={row.over ? Palette.fgFaint : Palette.fg} numberOfLines={2} style={row.kind === "task" && row.over ? styles.done : null}>
          {title}
        </AppText>
      </Pressable>
    </View>
  );
}

type Props = {
  today: string;
  day: string;
  onDay: (day: string) => void;
  tasks: Task[];
  events: CalendarEvent[];
  onToggle: (t: Task) => void;
  /** Puts the cursor in the field above, set to a to-do. */
  onAdd: () => void;
};

/** Home's first card, like the web's: seven days to look at, and what is on the chosen one, meetings and to-dos together in the order they happen. */
export function DayCard({ today, day, onDay, tasks, events, onToggle, onAdd }: Props) {
  const rows = dayRows(events, tasks, day, new Date());
  const late = day === today ? lateTasks(tasks, today) : [];
  const todos = rows.filter((r) => r.kind === "task");
  const name = dayName(day, today);
  return (
    <Card style={styles.card} accessibilityLabel="Your day">
      <View style={styles.head}>
        <AppText variant="heading" accessibilityRole="header">
          {name}
        </AppText>
        <AppText variant="small" color={Palette.fgSubtle} style={styles.count}>
          {todos.length ? `${todos.filter((r) => r.over).length} of ${todos.length} done` : ""}
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="All to-dos" hitSlop={10} onPress={() => router.navigate("/todo")} style={styles.all}>
          <AppText variant="small" color={Palette.fgMuted}>
            All to-dos
          </AppText>
          <Icon name="arrow-right" size={12} color={Palette.fgMuted} />
        </Pressable>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Day" style={styles.days}>
        {daysAhead(events, tasks, today).map(({ date, count }) => {
          const on = date === day;
          const ink = on ? Palette.onDark : Palette.fgMuted;
          return (
            <Pressable
              key={date}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${noon(date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}, ${count ? `${count} planned` : "nothing planned"}`}
              onPress={() => onDay(date)}
              style={[styles.day, on ? styles.dayOn : null]}
            >
              <AppText variant="label" color={ink}>
                {noon(date).toLocaleDateString(undefined, { weekday: "short" })}
              </AppText>
              <AppText variant="bodyStrong" color={on ? Palette.onDark : Palette.fg} style={styles.count}>
                {Number(date.slice(8))}
              </AppText>
              <View style={[styles.dot, count ? { backgroundColor: ink } : null]} />
            </Pressable>
          );
        })}
      </View>
      {late.length ? (
        <View accessibilityLabel="Overdue" style={styles.late}>
          {late.map((t) => (
            <View key={t.id} style={styles.row}>
              <Tick task={t} onToggle={onToggle} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${t.title}`} onPress={() => openTask(t.id)} style={styles.title}>
                <AppText variant="body" numberOfLines={2}>
                  {t.title}
                </AppText>
                <AppText variant="small" color={Palette.clayFg}>
                  Overdue · {noon(t.due_date!).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                </AppText>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {rows.length ? (
        <View>
          {rows.map((r, i) => (
            <Row key={`${r.kind}:${r.id}`} row={r} day={day} first={i === 0} onToggle={onToggle} />
          ))}
        </View>
      ) : (
        <View style={styles.empty}>
          <AppText variant="small" color={Palette.fgSubtle} style={styles.title}>
            {late.length ? "Nothing else planned today." : `Nothing planned ${name === "Today" || name === "Tomorrow" ? name.toLowerCase() : `on ${name}`}.`}
          </AppText>
          <Pressable accessibilityRole="button" hitSlop={4} onPress={onAdd} style={styles.add}>
            <Icon name="plus" size={12} color={Palette.fg} />
            <AppText variant="small" color={Palette.fg}>
              Add a to-do
            </AppText>
          </Pressable>
        </View>
      )}
    </Card>
  );
}

const styles = themedStyles(() => ({
  card: { padding: Space.lg, gap: Space.md },
  head: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  count: { fontVariant: ["tabular-nums"] },
  all: { marginLeft: "auto", minHeight: 28, flexDirection: "row", alignItems: "center", gap: 5 },
  days: { flexDirection: "row", gap: 2 },
  day: { flex: 1, minHeight: 60, alignItems: "center", justifyContent: "center", gap: 1, borderRadius: Radius.r2 },
  dayOn: { backgroundColor: Palette.fillDark },
  dot: { width: 4, height: 4, borderRadius: Radius.pill },
  late: { borderRadius: Radius.r2, backgroundColor: Palette.surfaceMuted, paddingRight: Space.md },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center" },
  line: { borderTopWidth: 1, borderTopColor: Palette.line },
  time: { width: 62, fontVariant: ["tabular-nums"] },
  tick: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  circle: { width: 22, height: 22, borderRadius: Radius.pill, borderWidth: 1.5, borderColor: Palette.fgFaint, alignItems: "center", justifyContent: "center" },
  circleOn: { backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  bar: { width: 3, height: 22, borderRadius: Radius.pill, backgroundColor: Palette.fillDark },
  barOver: { backgroundColor: Palette.lineStrong },
  title: { flex: 1, paddingVertical: 8 },
  done: { textDecorationLine: "line-through" },
  empty: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  add: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: Radius.r2, backgroundColor: Palette.surfaceMuted },
}));
