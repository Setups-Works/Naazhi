import { CUSTOM_WIDGET_LIMITS as L, drawWidget, newBlock, sourceDef, WIDGET_BUTTON_IDS, WIDGET_BUTTONS, WIDGET_SIZES, WIDGET_SOURCE_IDS, WIDGET_TINT_LABELS, WIDGET_TINTS, type CustomWidgetInput, type WidgetBlock, type WidgetSizeName } from "@untitled/logic/customWidgets";
import { customWidgetSchema } from "@untitled/validation/customWidgets";
import { useDeferredValue, useState } from "react";
import { Pressable, View } from "react-native";

import { useNow, useWidgetPreview, WIDGET_WORDS } from "./queries";
import { WidgetCard } from "./WidgetCard";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { DateField } from "@/components/ui/DatePicker";
import { Icon } from "@/components/ui/Icon";
import { PickerField } from "@/components/ui/PickerField";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import { Palette, Radius, Space, themedStyles, Tints } from "@/constants/theme";
import { Pills } from "@/features/settings/pages/ui";

const SIZES = (Object.keys(WIDGET_SIZES) as WidgetSizeName[]).map((key) => ({ key, label: WIDGET_SIZES[key].label }));
const COUNTS = Array.from({ length: L.count }, (_, i) => ({ value: i + 1, label: String(i + 1) }));

function BlockFields({ b, set }: { b: WidgetBlock; set: (change: Partial<WidgetBlock>) => void }) {
  const def = sourceDef(b.source);
  return (
    <>
      {/* Another source starts with its own choices; the number and the words carry over. */}
      <PickerField label="Show" value={b.source} options={WIDGET_SOURCE_IDS.map((id) => ({ value: id, label: sourceDef(id).label }))} onChange={(source) => set(newBlock(source, { count: b.count, match: b.match }))} />
      {def.shows.length > 1 ? <PickerField label="Which" value={b.show} options={def.shows.map((s) => ({ value: s.id, label: s.label }))} onChange={(show) => set({ show })} /> : null}
      {def.list && b.show !== "streak" ? (
        <>
          <PickerField label="How many" value={b.count} options={COUNTS} onChange={(count) => set({ count })} />
          <TextField label="Only with these words" value={b.match} maxLength={L.match} placeholder="Leave empty for all" onChangeText={(match) => set({ match })} />
        </>
      ) : null}
      {b.source === "countdown" ? (
        <>
          <TextField label="Counting down to" value={b.text} maxLength={L.text} placeholder="Holiday" onChangeText={(text) => set({ text })} />
          <DateField label="Day" value={b.date} clearable={false} onChange={(date) => set({ date })} />
        </>
      ) : null}
      {b.source === "text" ? <TextField label="Words" value={b.text} maxLength={L.text} multiline placeholder="One thing at a time" onChangeText={(text) => set({ text })} /> : null}
      {b.source === "buttons"
        ? WIDGET_BUTTON_IDS.map((id) => (
            <View key={id} style={styles.row}>
              <AppText variant="body" style={styles.flex}>
                {WIDGET_BUTTONS[id].label}
              </AppText>
              <Switch accessibilityLabel={`${WIDGET_BUTTONS[id].label} button`} value={b.buttons.includes(id)} onValueChange={(on) => set({ buttons: on ? [...b.buttons, id] : b.buttons.filter((x) => x !== id) })} />
            </View>
          ))
        : null}
    </>
  );
}

/** Everything about one widget, under a live picture of it in each size. Nothing is kept until Save. */
export function WidgetForm({ initial, editing, busy, error, onSave, onCancel }: { initial: CustomWidgetInput; editing: boolean; busy: boolean; error: string; onSave: (w: CustomWidgetInput) => void; onCancel: () => void }) {
  const [w, setW] = useState(initial);
  const [size, setSize] = useState<WidgetSizeName>("medium");
  const [problem, setProblem] = useState("");
  const now = useNow();
  const set = (change: Partial<CustomWidgetInput>) => setW((c) => ({ ...c, ...change }));
  const setBlock = (i: number, change: Partial<WidgetBlock>) => set({ blocks: w.blocks.map((b, j) => (j === i ? { ...b, ...change } : b)) });
  const checked = customWidgetSchema.safeParse(w);
  // The name and colour change on the picture at once; only the blocks need the server.
  const blocks = useDeferredValue(checked.success ? JSON.stringify(checked.data.blocks) : "");
  const { data: feed, isError } = useWidgetPreview(blocks ? { title: "Preview", tint: "green", details: true, blocks: JSON.parse(blocks) as WidgetBlock[] } : null);

  function save() {
    if (!checked.success) return setProblem(checked.error.issues[0]?.message ?? "Check the fields above.");
    setProblem("");
    onSave(checked.data);
  }

  return (
    <View style={styles.form}>
      <View style={styles.preview}>
        {feed ? (
          <WidgetCard picture size={size} face={drawWidget({ ...feed, title: w.title || "Widget", tint: w.tint, details: w.details }, now, WIDGET_WORDS)} />
        ) : (
          <View style={styles.blank}>
            <AppText variant="small" align="center">
              {isError ? "The preview could not be loaded. You can still save." : checked.success ? "Loading the preview…" : checked.error.issues[0]?.message}
            </AppText>
          </View>
        )}
      </View>
      <Pills label="Size shown" value={size} options={SIZES} onChange={setSize} />
      <TextField label="Name" value={w.title} maxLength={L.title} placeholder="Next meetings" onChangeText={(title) => set({ title })} />
      <View accessibilityRole="radiogroup" accessibilityLabel="Colour" style={styles.tints}>
        {WIDGET_TINTS.map((t) => (
          <Pressable key={t} accessibilityRole="radio" accessibilityLabel={WIDGET_TINT_LABELS[t]} accessibilityState={{ checked: w.tint === t }} onPress={() => set({ tint: t })} style={[styles.tint, { backgroundColor: Tints[t].bg, borderColor: w.tint === t ? Palette.fg : Tints[t].line }]}>
            {w.tint === t ? <Icon name="check" size={13} color={Palette.fg} /> : null}
          </Pressable>
        ))}
      </View>

      {w.blocks.map((b, i) => (
        <View key={i} style={styles.part}>
          {w.blocks.length > 1 ? (
            <View style={styles.row}>
              <AppText variant="label" style={styles.flex}>{`Part ${i + 1}`}</AppText>
              {i > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Move part ${i + 1} up`} hitSlop={8} onPress={() => set({ blocks: w.blocks.map((x, j) => (j === i - 1 ? b : j === i ? w.blocks[i - 1]! : x)) })} style={styles.small}>
                  <Icon name="arrow-up" size={14} color={Palette.fgMuted} />
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove part ${i + 1}`} hitSlop={8} onPress={() => set({ blocks: w.blocks.filter((_, j) => j !== i) })} style={styles.small}>
                <Icon name="trash-can" size={14} color={Palette.fgMuted} />
              </Pressable>
            </View>
          ) : null}
          <BlockFields b={b} set={(change) => setBlock(i, change)} />
        </View>
      ))}
      {w.blocks.length < L.blocks ? <Button title="Add another part" kind="secondary" icon="plus" onPress={() => set({ blocks: [...w.blocks, newBlock(WIDGET_SOURCE_IDS.find((s) => !w.blocks.some((b) => b.source === s)) ?? "tasks")] })} /> : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="body">Show details</AppText>
          <AppText variant="small" color={Palette.fgSubtle}>
            The smaller second line: time, place or day
          </AppText>
        </View>
        <Switch accessibilityLabel="Show details" value={w.details} onValueChange={(details) => set({ details })} />
      </View>
      {problem || error ? <Banner kind="error">{problem || error}</Banner> : null}
      <Button title={editing ? "Save" : "Add widget"} loading={busy} onPress={save} />
      <Button title="Cancel" kind="secondary" onPress={onCancel} />
    </View>
  );
}

const styles = themedStyles(() => ({
  form: { gap: Space.md },
  preview: { alignItems: "center" },
  blank: { width: "100%", minHeight: 155, borderRadius: Radius.r4, borderWidth: 1, borderColor: Palette.line, padding: 16, alignItems: "center", justifyContent: "center" },
  tints: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tint: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  part: { gap: Space.md, borderWidth: 1, borderColor: Palette.line, borderRadius: Radius.r3, padding: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: Space.md, minHeight: 40 },
  small: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1 },
}));
