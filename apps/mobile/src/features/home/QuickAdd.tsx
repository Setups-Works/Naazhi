import { useState, type RefObject } from "react";
import { AccessibilityInfo, Pressable, TextInput, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { TextInputHandle } from "@/types/native";
import { Font, Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { askChat } from "@/features/chat/handoff";

export type QuickMode = "task" | "journal" | "ask";
const MODES: Record<QuickMode, { label: string; icon: IconName; placeholder: string; submit: string; max: number }> = {
  task: { label: "To-do", icon: "list-check", placeholder: "Add a to-do", submit: "Add to-do", max: 300 },
  journal: { label: "Journal", icon: "book-open", placeholder: "How is today going?", submit: "Save entry", max: 50000 },
  ask: { label: "Ask", icon: "wand-magic-sparkles", placeholder: "Ask Naazhi anything", submit: "Ask Naazhi", max: 500 },
};

type Props = {
  input: RefObject<TextInputHandle | null>;
  mode: QuickMode;
  onMode: (mode: QuickMode) => void;
  /** The day a to-do is added to, in words ("Wednesday"); empty for today. */
  forDay: string;
  /** Save the text; call `failed` to put it back in the field. */
  onTask: (title: string, failed: () => void) => void;
  onJournal: (body: string, failed: () => void) => void;
};

/** Home's one field for everything, like the web's: a to-do, a line in today's journal, or a question for the chat. Each keeps its own unsent text. */
export function QuickAdd({ input, mode, onMode, forDay, onTask, onJournal }: Props) {
  const [texts, setTexts] = useState<Record<QuickMode, string>>({ task: "", journal: "", ask: "" });
  const [status, setStatus] = useState("");
  const m = MODES[mode];
  const text = texts[mode];
  const placeholder = mode === "task" && forDay ? `Add a to-do for ${forDay}` : m.placeholder;
  const write = (value: string) => {
    setTexts((all) => ({ ...all, [mode]: value }));
    if (status) setStatus("");
  };
  // Return hands over its own text: autocorrect can change the last word after the state was read.
  const submit = (typed: string = text) => {
    const value = typed.trim();
    if (!value) return;
    write("");
    if (mode === "ask") return askChat(value);
    const failed = () => {
      setTexts((all) => ({ ...all, [mode]: all[mode] || value }));
      setStatus("That didn’t save. Try again.");
    };
    if (mode === "task") onTask(value, failed);
    else onJournal(value, failed);
    const done = mode === "journal" ? "Saved to today’s journal." : `Added to ${forDay || "today"}.`;
    setStatus(done);
    AccessibilityInfo.announceForAccessibility(done);
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.box}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={write}
          onSubmitEditing={mode === "journal" ? undefined : (e) => submit(e.nativeEvent.text)}
          multiline={mode === "journal"}
          returnKeyType={mode === "ask" ? "send" : "done"}
          submitBehavior={mode === "task" ? "submit" : mode === "ask" ? "blurAndSubmit" : "newline"}
          placeholder={`${placeholder}…`}
          placeholderTextColor={Palette.fgSubtle}
          maxLength={m.max}
          accessibilityLabel={placeholder}
          style={styles.input}
        />
        <View style={styles.row}>
          <View accessibilityRole="radiogroup" accessibilityLabel="What to add" style={styles.modes}>
            {(Object.keys(MODES) as QuickMode[]).map((k) => (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: k === mode }} accessibilityLabel={MODES[k].label} hitSlop={4} onPress={() => onMode(k)} style={[styles.mode, k === mode ? styles.modeOn : null]}>
                <Icon name={MODES[k].icon} size={13} color={k === mode ? Palette.fg : Palette.fgSubtle} />
                <AppText variant="small" color={k === mode ? Palette.fg : Palette.fgMuted}>
                  {MODES[k].label}
                </AppText>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={m.submit} accessibilityState={{ disabled: !text.trim() }} disabled={!text.trim()} hitSlop={4} onPress={() => submit()} style={[styles.send, text.trim() ? null : styles.off]}>
            <Icon name="arrow-up" size={16} color={Palette.onDark} />
          </Pressable>
        </View>
      </View>
      {status ? (
        <AppText variant="small" color={Palette.fgSubtle} style={styles.status}>
          {status}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: { gap: 6 },
  box: { borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.lineStrong, backgroundColor: Palette.surface, padding: Space.sm },
  input: { ...Font.sans, minHeight: 44, maxHeight: 140, fontSize: 16, color: Palette.fg, paddingHorizontal: Space.sm, paddingVertical: 10 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Space.sm },
  modes: { flexDirection: "row", gap: 2 },
  mode: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, borderRadius: Radius.r2 },
  modeOn: { backgroundColor: Palette.surfaceMuted },
  send: { width: 38, height: 38, borderRadius: Radius.r2, alignItems: "center", justifyContent: "center", backgroundColor: Palette.fillDark },
  off: { opacity: 0.25 },
  status: { paddingHorizontal: Space.xs },
}));
