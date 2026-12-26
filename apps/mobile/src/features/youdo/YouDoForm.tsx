import { clockLabel, reminderTimes } from "@untitled/logic";
import { DAY_NAMES, REPEAT_LABELS, YOUDO_DAYS, YOUDO_LIMITS, YOUDO_READS, YOUDO_REPEATS, youDoWhen, type YouDoInput } from "@untitled/logic/youdo";
import { youDoInputSchema } from "@untitled/validation/youdo";
import { useState } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { PickerField } from "@/components/ui/PickerField";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import { Palette, Space, themedStyles } from "@/constants/theme";
import { Pills } from "@/features/settings/pages/ui";

/** Everything about one YouDo: what, when, what it may read and where the result goes. Nothing is set up until Save. */
export function YouDoForm({ initial, editing, mail, busy, error, onSave, onCancel }: { initial: YouDoInput; editing: boolean; mail: boolean; busy: boolean; error: string; onSave: (y: YouDoInput) => void; onCancel: () => void }) {
  const [y, setY] = useState<YouDoInput>(initial);
  const [problem, setProblem] = useState("");
  const set = (change: Partial<YouDoInput>) => setY((c) => ({ ...c, ...change }));
  const byMail = y.trigger === "email";

  function save() {
    const r = youDoInputSchema.safeParse(y);
    if (!r.success) return setProblem(r.error.issues[0]?.message ?? "Check the fields above.");
    setProblem("");
    onSave(r.data);
  }

  return (
    <View style={styles.form}>
      <TextField label="Name" value={y.title} maxLength={YOUDO_LIMITS.title} placeholder="Morning read" onChangeText={(title) => set({ title })} />
      <TextField label="What should Naazhi do?" value={y.instruction} maxLength={YOUDO_LIMITS.instruction} multiline minHeight={110} placeholder="Tell me what needs me today, starting with the one thing to do first." onChangeText={(instruction) => set({ instruction })} />

      <AppText variant="label">When?</AppText>
      <Pills
        label="When"
        value={y.trigger}
        options={[
          { key: "schedule", label: "At set times" },
          { key: "email", label: "When an email arrives" },
        ]}
        onChange={(trigger) => set({ trigger })}
      />
      {byMail ? (
        <>
          <TextField label="Which email? Words, or a Gmail search" value={y.mail_match} maxLength={100} autoCapitalize="none" placeholder="subject:invoice" onChangeText={(mail_match) => set({ mail_match })} />
          {mail ? null : <Banner>This needs Gmail. Connect Google in Settings first.</Banner>}
        </>
      ) : (
        <>
          <PickerField label="Repeats" value={y.repeat} options={YOUDO_REPEATS.map((r) => ({ value: r, label: REPEAT_LABELS[r] }))} onChange={(repeat) => set({ repeat, weekday: y.weekday ?? "mon", month_day: y.month_day ?? 1 })} />
          {y.repeat === "weekly" ? <PickerField label="Day" value={y.weekday ?? "mon"} options={YOUDO_DAYS.map((d) => ({ value: d, label: DAY_NAMES[d] }))} onChange={(weekday) => set({ weekday })} /> : null}
          {y.repeat === "monthly" ? <PickerField label="Day of the month" value={y.month_day ?? 1} options={Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} onChange={(month_day) => set({ month_day })} /> : null}
          <PickerField label="Time" value={y.time} options={reminderTimes(y.time).map((t) => ({ value: t, label: clockLabel(t) }))} onChange={(time) => set({ time })} />
        </>
      )}

      <AppText variant="label">What may it read?</AppText>
      <View style={styles.reads}>
        {YOUDO_READS.map((r) => {
          const forced = r.id === "mail" && byMail;
          return (
            <View key={r.id} style={styles.read}>
              <View style={styles.readText}>
                <AppText variant="body">{r.label}</AppText>
                <AppText variant="small" color={Palette.fgSubtle}>
                  {r.note}
                </AppText>
              </View>
              <Switch accessibilityLabel={r.label} value={forced || y.reads.includes(r.id)} disabled={forced} onValueChange={(on) => set({ reads: on ? [...y.reads, r.id] : y.reads.filter((x) => x !== r.id) })} />
            </View>
          );
        })}
      </View>
      {byMail || y.reads.some((r) => r !== "web") ? (
        <AppText variant="small" color={Palette.fgSubtle}>
          What you turn on is sent to the AI each time this runs, so it can write the result. Nothing else is.
        </AppText>
      ) : null}

      <AppText variant="label">Where should the result go?</AppText>
      <Pills
        label="Result"
        value={y.deliver}
        options={[
          { key: "chat", label: "A chat you can reply in" },
          { key: "note", label: "A new note" },
        ]}
        onChange={(deliver) => set({ deliver })}
      />
      <AppText variant="small" color={Palette.fgMuted}>
        {youDoWhen(y)}
      </AppText>
      {problem || error ? <Banner kind="error">{problem || error}</Banner> : null}
      <Button title={editing ? "Save" : "Set it up"} loading={busy} onPress={save} />
      <Button title="Cancel" kind="secondary" onPress={onCancel} />
    </View>
  );
}

const styles = themedStyles(() => ({
  form: { gap: Space.md },
  reads: { gap: Space.sm },
  read: { flexDirection: "row", alignItems: "center", gap: Space.md, minHeight: 48 },
  readText: { flex: 1, gap: 1 },
}));
