import { emptyDraft } from "@untitled/logic";
import type { Task } from "@untitled/types";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { useSubTasks, useTaskActions } from "./queries";
import { TaskRow } from "./TaskRow";
import { useToggleTask } from "./useToggleTask";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { TextField } from "@/components/ui/TextField";
import { Palette, Radius, themedStyles } from "@/constants/theme";
import { errorMessage } from "@/lib/api";
import { useToday } from "@/lib/useToday";

/** The steps of a to-do: list, tick, add and delete them (the web's section in TaskDialog). */
export function SubTasks({ task }: { task: Task }) {
  const today = useToday();
  const subs = useSubTasks(task.id);
  const toggle = useToggleTask();
  const { add, remove } = useTaskActions(today);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  function submit(typed: string = title) {
    const t = typed.trim();
    if (!t || add.isPending) return;
    setError("");
    add.mutate(emptyDraft({ title: t, parent_id: task.id, list_id: task.list_id, due_date: task.due_date }), {
      onSuccess: () => setTitle(""),
      onError: (e) => setError(errorMessage(e, "Couldn’t add that sub-task.")),
    });
  }

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <AppText variant="label" color={Palette.fgMuted} accessibilityRole="header">
          Sub-tasks
        </AppText>
        {subs.length ? <AppText variant="small">{`${subs.filter((s) => s.done).length}/${subs.length}`}</AppText> : null}
      </View>
      {subs.map((s) => (
        <View key={s.id} style={styles.row}>
          <View style={styles.flex}>
            {/* The date is the parent's, already shown above. */}
            <TaskRow task={{ ...s, due_date: null }} today={today} onToggle={() => toggle(s)} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete sub-task “${s.title}”`}
            hitSlop={8}
            onPress={() => remove.mutate(s.id, { onError: (e) => setError(errorMessage(e, "Couldn’t delete that sub-task.")) })}
            style={styles.icon}
          >
            <Icon name="trash" size={15} color={Palette.fgSubtle} />
          </Pressable>
        </View>
      ))}
      <View style={styles.add}>
        <View style={styles.flex}>
          <TextField
            label="Add a sub-task"
            value={title}
            onChangeText={setTitle}
            maxLength={300}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={(e) => submit(e.nativeEvent.text)}
            error={error || null}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add sub-task"
          accessibilityState={{ disabled: !title.trim() || add.isPending }}
          disabled={!title.trim() || add.isPending}
          onPress={() => submit()}
          style={[styles.icon, styles.plus, !title.trim() ? styles.off : null]}
        >
          <Icon name="plus" size={16} color={Palette.fg} />
        </Pressable>
      </View>
    </Card>
  );
}

const styles = themedStyles(() => ({
  card: { gap: 6 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: Radius.pill },
  add: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  plus: { marginBottom: 3, borderWidth: 1, borderColor: Palette.line },
  off: { opacity: 0.45 },
}));
