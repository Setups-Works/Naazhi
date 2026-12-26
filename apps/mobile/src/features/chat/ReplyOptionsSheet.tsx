import { REPLY_MODES } from "@untitled/logic";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { setReplyOptions, useReplyOptions } from "./replyOptions";
import type { AiProvider } from "./types";
import { AppText } from "@/components/ui/AppText";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/Switch";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";

const ICON = { quick: "bolt", think: "lightbulb", deep: "magnifying-glass" } as const;

/** How the next answer is made: web search on or off, and quick, thought through or researched. Hidden for an AI that can't do either. */
export function ReplyOptionsButton({ provider }: { provider: AiProvider | undefined }) {
  const { web, mode } = useReplyOptions();
  const [open, setOpen] = useState(false);
  const mayWeb = provider?.can?.includes("web") ?? false;
  const mayThink = provider?.can?.includes("think") ?? false;
  if (!mayWeb && !mayThink) return null;
  const special = mode !== "quick";
  const chosen = REPLY_MODES.find((m) => m.id === mode)!;
  const state = [mayThink ? chosen.label : "", mayWeb ? `web search ${web || mode === "deep" ? "on" : "off"}` : ""].filter(Boolean).join(", ");
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`How to answer: ${state}`} hitSlop={4} onPress={() => setOpen(true)} style={[styles.button, special ? styles.on : null]}>
        <Icon name={special ? ICON[mode] : web && mayWeb ? "earth-americas" : "sliders"} size={18} color={special ? Palette.fg : Palette.fgMuted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="How to answer">
        <View style={styles.list}>
          {mayThink
            ? REPLY_MODES.map((m) => (
                <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ selected: m.id === mode }} onPress={() => setReplyOptions({ mode: m.id })} style={({ pressed }) => [styles.row, m.id === mode || pressed ? styles.on : null]}>
                  <Icon name={ICON[m.id]} size={18} color={Palette.fgMuted} />
                  <View style={styles.text}>
                    <AppText variant="bodyStrong">{m.label}</AppText>
                    <AppText variant="small" color={Palette.fgSubtle}>
                      {m.note}
                    </AppText>
                  </View>
                  {m.id === mode ? <Icon name="check" size={14} color={Palette.fg} /> : null}
                </Pressable>
              ))
            : null}
          {mayWeb ? (
            <View style={[styles.row, styles.web]}>
              <Icon name="earth-americas" size={18} color={Palette.fgMuted} />
              <View style={styles.text}>
                <AppText variant="bodyStrong">Search the web</AppText>
                <AppText variant="small" color={Palette.fgSubtle}>
                  {mode === "deep" ? "Research always uses the web" : "When an answer needs it, with its sources"}
                </AppText>
              </View>
              <Switch accessibilityLabel="Search the web" value={web || mode === "deep"} disabled={mode === "deep"} onValueChange={(on) => setReplyOptions({ web: on })} />
            </View>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}

const styles = themedStyles(() => ({
  button: { width: 38, height: 38, borderRadius: Radius.pill, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: Palette.surfaceMuted },
  list: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: Space.md, minHeight: 60, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.r2 },
  web: { marginTop: Space.sm, borderRadius: 0, borderTopWidth: 1, borderTopColor: Palette.line, paddingTop: Space.md },
  text: { flex: 1, gap: 2 },
}));
