"use no memo"; // this folder is loaded by the widget renderer's startup: see HomeWidget.tsx
import { WIDGET_SCHEME } from "@untitled/logic";
import { widgetSays, type WidgetFeed } from "@untitled/logic/customWidgets";
import { ownWidgets } from "@untitled/logic/homeWidgets";
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { WidgetConfigurationScreenProps } from "react-native-android-widget";

import { place, readHome, takePending } from "../store";
import { drawOne } from "./index";
import { Palette, Tints } from "@/constants/theme";

/**
 * Android opens this when "My widget" is added or set up again: which of the person's widgets it shows. It stands on its own, outside the
 * app's screens. A widget sent here from Workspace was chosen already, so it goes straight on.
 */
export function ChooseWidget({ widgetInfo, renderWidget, setResult }: WidgetConfigurationScreenProps) {
  const [own, setOwn] = useState<WidgetFeed[] | null>(null);
  useEffect(() => {
    void (async () => {
      const chosen = await takePending();
      if (chosen) {
        await place(widgetInfo.widgetId, chosen);
        renderWidget(await drawOne(widgetInfo));
        return setResult("ok");
      }
      setOwn(ownWidgets((await readHome()).feeds ?? []));
    })();
  }, [widgetInfo, renderWidget, setResult]);

  const choose = async (id: string) => {
    await place(widgetInfo.widgetId, id);
    renderWidget(await drawOne(widgetInfo));
    setResult("ok");
  };
  const text = { color: Palette.fg };
  const muted = { color: Palette.fgMuted };
  if (!own) return <View style={[styles.page, { backgroundColor: Palette.page }]} />;
  return (
    <ScrollView style={{ backgroundColor: Palette.page }} contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" style={[styles.title, text]}>
        Which widget?
      </Text>
      {own.length ? null : <Text style={[styles.body, muted]}>You haven’t made one yet. Make it in Workspace, then add it from there.</Text>}
      {own.map((w) => (
        <Pressable key={w.id} accessibilityRole="button" onPress={() => void choose(w.id)} style={[styles.row, { backgroundColor: Tints[w.tint].bg, borderColor: Tints[w.tint].line }]}>
          <Text style={[styles.name, text]}>{w.title}</Text>
          <Text style={[styles.small, muted]}>{widgetSays(w)}</Text>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (!own.length) void Linking.openURL(`${WIDGET_SCHEME}/workspace?view=workspace`);
          setResult("cancel");
        }}
        style={[styles.button, { backgroundColor: Palette.fillDark }]}
      >
        <Text style={[styles.name, { color: Palette.onDark }]}>{own.length ? "Cancel" : "Open Workspace"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, paddingTop: 64, gap: 12 },
  title: { fontSize: 24, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22 },
  row: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 4 },
  name: { fontSize: 16, fontWeight: "600" },
  small: { fontSize: 13, lineHeight: 18 },
  button: { borderRadius: 14, minHeight: 48, alignItems: "center", justifyContent: "center" },
});
