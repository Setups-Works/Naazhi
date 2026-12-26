import { clockLabel, LEAD_CHOICES, leadLabel, reminderTimes, type ReminderSettings } from "@untitled/logic";
import { useState } from "react";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/Switch";
import { Palette, themedStyles } from "@/constants/theme";
import { Group, Row, SaveError, ValueButton } from "@/features/settings/pages/ui";
import { usePrefsSave } from "@/features/settings/usePrefsSave";

type TimeKey = "summaryTime" | "journalTime" | "quietFrom" | "quietTo";
const TITLES: Record<TimeKey | "leadMinutes", string> = {
  summaryTime: "Morning summary",
  journalTime: "Journal time",
  quietFrom: "Quiet from",
  quietTo: "Quiet until",
  leadMinutes: "Before a set time",
};

/** When reminders arrive, for the whole account: the same choices as Settings → Notifications on the web. */
export function ReminderTimes() {
  const { prefs, change, error } = usePrefsSave();
  const [picking, setPicking] = useState<TimeKey | "leadMinutes" | null>(null);
  const r = prefs.reminders;
  const set = (patch: Partial<ReminderSettings>) => void change({ reminders: { ...r, ...patch } });
  const time = (key: TimeKey) => <ValueButton label={TITLES[key]} value={clockLabel(r[key])} onPress={() => setPicking(key)} />;
  const toggle = (key: "evening" | "weekly" | "quiet", label: string) => <Switch accessibilityLabel={label} value={r[key]} onValueChange={(v) => set({ [key]: v })} />;

  const choices: { key: string; label: string; on: boolean; pick: () => void }[] =
    picking === "leadMinutes"
      ? LEAD_CHOICES.map((m) => ({ key: String(m), label: leadLabel(m), on: r.leadMinutes === m, pick: () => set({ leadMinutes: m }) }))
      : picking
        ? // Half hours keep the list short enough to scroll; a time already set in between stays in it.
          reminderTimes(r[picking])
            .filter((t) => t.endsWith(":00") || t.endsWith(":30") || t === r[picking])
            .map((t) => ({ key: t, label: clockLabel(t), on: r[picking] === t, pick: () => set({ [picking]: t }) }))
        : [];

  return (
    <>
      <SaveError error={error} />
      <Group title="Reminder times" note="on all your devices">
        <Row title="Morning summary" description="What is due today and what is overdue.">
          {time("summaryTime")}
        </Row>
        <Row title="Before a set time" description="An early alert for to-dos and events. There is always one on the time too.">
          <ValueButton label={TITLES.leadMinutes} value={leadLabel(r.leadMinutes)} onPress={() => setPicking("leadMinutes")} />
        </Row>
        <Row title="Journal time" description="On days without an entry.">
          {time("journalTime")}
        </Row>
        <Row title="Evening check" description="At 6:00 PM, what is still open today.">
          {toggle("evening", "Evening check")}
        </Row>
        <Row title="Weekly review" description="On Sunday at 5:00 PM, what the coming week holds." last>
          {toggle("weekly", "Weekly review")}
        </Row>
      </Group>
      <Group title="Quiet hours">
        <Row title="Quiet hours" description="Hold reminders back, except to-dos you gave a time." last={!r.quiet}>
          {toggle("quiet", "Quiet hours")}
        </Row>
        {r.quiet ? <Row title="From">{time("quietFrom")}</Row> : null}
        {r.quiet ? (
          <Row title="Until" last>
            {time("quietTo")}
          </Row>
        ) : null}
      </Group>
      <Sheet visible={picking !== null} onClose={() => setPicking(null)} title={picking ? TITLES[picking] : undefined}>
        {choices.map((c) => (
          <Pressable
            key={c.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: c.on }}
            style={styles.option}
            onPress={() => {
              c.pick();
              setPicking(null);
            }}
          >
            <AppText variant="body">{c.label}</AppText>
            {c.on ? <Icon name="check" size={14} color={Palette.greenFg} /> : null}
          </Pressable>
        ))}
      </Sheet>
    </>
  );
}

const styles = themedStyles(() => ({
  option: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
}));
