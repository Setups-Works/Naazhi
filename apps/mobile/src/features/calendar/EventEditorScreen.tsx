import { clockLabel, EVENT_TIMES, EVENT_TONES, eventDraftError, eventToDraft, isoDate, moveEventStart, newDraft, type EventDraft } from "@untitled/logic";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { useCalendarActions, useCalendarEvents } from "./queries";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/Confirm";
import { DateField } from "@/components/ui/DatePicker";
import { DetailBar } from "@/components/ui/DetailBar";
import { Icon } from "@/components/ui/Icon";
import { PickerField } from "@/components/ui/PickerField";
import { Screen } from "@/components/ui/Screen";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import { Palette, Radius, Space, Tints, themedStyles } from "@/constants/theme";
import { errorMessage } from "@/lib/api";

const EDGES: ("top" | "left" | "right" | "bottom")[] = ["top", "left", "right", "bottom"];

/** The next full hour, so a new event for today doesn't start in the past. */
function nextHour() {
  return `${String(Math.min(new Date().getHours() + 1, 23)).padStart(2, "0")}:00`;
}

/** Create or change a calendar event (the web's event dialog). `/event/new?date=2026-12-26` starts one on that day. */
export function EventEditorScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const eventsQ = useCalendarEvents();
  if (id === "new") {
    const day = date ?? isoDate();
    return <Form id={null} initial={newDraft(day, day === isoDate() ? nextHour() : undefined)} />;
  }
  const event = eventsQ.data?.find((e) => e.id === id);
  if (event) return <Form id={event.id} initial={eventToDraft(event)} />;
  return (
    <Screen edges={EDGES}>
      <DetailBar label="Event" onClose={() => router.back()} />
      {eventsQ.isPending ? (
        <LoadingState />
      ) : (
        <ErrorState message={eventsQ.isError ? errorMessage(eventsQ.error) : "This event no longer exists."} onRetry={() => void eventsQ.refetch()} />
      )}
    </Screen>
  );
}

function Form({ id, initial }: { id: string | null; initial: EventDraft }) {
  const { save, remove } = useCalendarActions();
  const { ask, dialog } = useConfirm();
  const [d, setD] = useState(initial);
  const [error, setError] = useState("");
  const set = (p: Partial<EventDraft>) => setD((x) => ({ ...x, ...p }));
  const busy = save.isPending || remove.isPending;

  function submit() {
    const wrong = eventDraftError(d);
    setError(wrong);
    if (wrong) return;
    save.mutate({ id, draft: d }, { onSuccess: () => router.back(), onError: (e) => setError(errorMessage(e, "Couldn’t save that event.")) });
  }

  async function confirmDelete() {
    if (!id || !(await ask({ title: "Delete this event?", body: d.title, confirmLabel: "Delete event", danger: true }))) return;
    remove.mutate(id, { onSuccess: () => router.back(), onError: (e) => setError(errorMessage(e, "Couldn’t delete that event.")) });
  }

  const time = (label: string, value: string, onChange: (t: string) => void) => (
    <View style={styles.time}>
      <PickerField label={label} value={value} options={[...new Set([...EVENT_TIMES, value])].sort().map((t) => ({ value: t, label: clockLabel(t) }))} onChange={onChange} />
    </View>
  );

  return (
    <Screen edges={EDGES}>
      {dialog}
      <DetailBar label={id ? "Edit event" : "New event"} onClose={() => router.back()} closeLabel="Cancel" />
      <TextField label="Title" value={d.title} onChangeText={(title) => set({ title })} maxLength={300} autoFocus={!id} />
      <View style={styles.allDay}>
        <AppText variant="body">All day</AppText>
        <Switch value={d.all_day} onValueChange={(all_day) => set({ all_day })} accessibilityLabel="All day" />
      </View>
      <View style={styles.row}>
        <View style={styles.date}>
          <DateField label="Starts" value={d.start_date} clearable={false} onChange={(day) => day && setD((x) => moveEventStart(x, day, x.start_time))} />
        </View>
        {d.all_day ? null : time("Start time", d.start_time, (t) => setD((x) => moveEventStart(x, x.start_date, t)))}
      </View>
      <View style={styles.row}>
        <View style={styles.date}>
          <DateField label="Ends" value={d.end_date} clearable={false} onChange={(day) => day && set({ end_date: day })} />
        </View>
        {d.all_day ? null : time("End time", d.end_time, (t) => set({ end_time: t }))}
      </View>
      <TextField label="Location or meeting link" value={d.location} onChangeText={(location) => set({ location })} maxLength={300} />
      <View style={styles.tones} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {EVENT_TONES.map((t) => (
          <Pressable key={t} accessibilityRole="radio" accessibilityLabel={t} accessibilityState={{ checked: d.color === t }} hitSlop={4} onPress={() => set({ color: t })} style={[styles.tone, { backgroundColor: Tints[t].fg }]}>
            {d.color === t ? <Icon name="check" size={14} color={Palette.onDark} /> : null}
          </Pressable>
        ))}
      </View>
      <TextField label="Notes" value={d.description} onChangeText={(description) => set({ description })} multiline minHeight={90} maxLength={5000} />
      {error ? <Banner kind="error">{error}</Banner> : null}
      <Button title={id ? "Save changes" : "Add event"} loading={save.isPending} disabled={busy} onPress={submit} />
      {id ? <Button title="Delete event" kind="danger" icon="trash" loading={remove.isPending} disabled={busy} onPress={() => void confirmDelete()} /> : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  allDay: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  row: { flexDirection: "row", gap: Space.sm },
  date: { flex: 1.5 },
  time: { flex: 1 },
  tones: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 4 },
  tone: { width: 32, height: 32, borderRadius: Radius.pill, alignItems: "center", justifyContent: "center" },
}));
