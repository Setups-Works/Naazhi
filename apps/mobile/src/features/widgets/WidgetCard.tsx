import { fitWidget, showsHeading, WIDGET_PARTS as P, WIDGET_SIZES, widgetSizeFor, type WidgetFace, type WidgetLine, type WidgetSizeName } from "@untitled/logic/customWidgets";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Icon } from "@/components/ui/Icon";
import { Font, Palette, Radius, themedStyles, Tints } from "@/constants/theme";
import { openWeb } from "@/lib/webSheet";

/** Opens what a line is about: its screen in the app, or its page when it lives in another service. */
const openLine = (l: { app: string; web: string }) => (l.web.startsWith("https://") ? openWeb(l.web) : router.push(l.app as Href));

function Line({ line: l, done, picture, onTick }: { line: WidgetLine; done: boolean; picture: boolean; onTick?: (id: string, done: boolean) => void }) {
  const text = (
    <>
      <AppText style={[l.big ? styles.big : styles.lineText, done ? styles.done : null]} numberOfLines={l.wrap}>
        {l.title}
      </AppText>
      {l.detail ? (
        <AppText style={styles.detail} color={l.late && !done ? Palette.clayFg : Palette.fgMuted} numberOfLines={1}>
          {l.detail}
        </AppText>
      ) : null}
    </>
  );
  const tick = l.task === null ? null : <View style={[styles.tick, done ? styles.tickOn : null]}>{done ? <Icon name="check" size={10} color={Palette.onDark} /> : null}</View>;
  if (picture)
    return (
      <View style={styles.line}>
        {tick}
        <View style={styles.flex}>{text}</View>
      </View>
    );
  return (
    <View style={styles.line}>
      {tick && onTick ? (
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Done: ${l.title}`} hitSlop={10} onPress={() => onTick(l.task!, !done)}>
          {tick}
        </Pressable>
      ) : (
        tick
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${l.title}`} onPress={() => openLine(l)} style={styles.flex}>
        {text}
      </Pressable>
    </View>
  );
}

/** One widget at its real home-screen size, with only the rows that fit. A `picture` of one (the builder's, a draft's) does nothing when tapped. */
export function WidgetCard({ face: whole, size = widgetSizeFor(whole), ticked = [], onTick, picture = false, menu }: { face: WidgetFace; size?: WidgetSizeName; ticked?: readonly string[]; onTick?: (id: string, done: boolean) => void; picture?: boolean; menu?: ReactNode }) {
  const box = WIDGET_SIZES[size];
  const face = fitWidget(whole, box.room, size === "small");
  const tone = Tints[face.tint];
  return (
    <View accessibilityLabel={`Widget: ${face.title}`} style={[styles.card, { height: box.height, maxWidth: size === "small" ? box.width : undefined, backgroundColor: tone.bg, borderColor: tone.line }]}>
      <View style={styles.head}>
        <AppText style={styles.title} numberOfLines={1}>
          {face.title}
        </AppText>
        {face.more > 0 ? (
          <AppText style={styles.detail} color={Palette.fgMuted}>
            +{face.more}
          </AppText>
        ) : null}
        {menu}
      </View>
      {face.blocks.map((b, i) => (
        <View key={i} style={styles.block}>
          {showsHeading(face, b) ? (
            <AppText style={styles.heading} color={Palette.fgMuted} numberOfLines={1}>
              {b.heading}
            </AppText>
          ) : null}
          {!b.lines.length && !b.buttons.length && b.empty ? (
            <AppText style={styles.lineText} color={Palette.fgMuted} numberOfLines={1}>
              {b.empty}
            </AppText>
          ) : null}
          {b.buttons.length ? (
            <View style={styles.buttons}>
              {b.buttons.map((x) => (
                <Pressable key={x.label} accessibilityRole="button" accessibilityLabel={x.label} disabled={picture} onPress={() => openLine(x)} style={styles.button}>
                  <AppText style={styles.buttonText} numberOfLines={1}>
                    {x.label}
                  </AppText>
                </Pressable>
              ))}
            </View>
          ) : null}
          {b.lines.map((l) => (
            <Line key={l.id} line={l} done={l.task !== null && ticked.includes(l.task)} picture={picture} onTick={onTick} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { width: "100%", borderRadius: Radius.r4, borderWidth: 1, padding: 15, gap: P.gap, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 8, height: P.title },
  title: { ...Font.sansSemi, flex: 1, fontSize: 15, lineHeight: P.title },
  heading: { fontSize: 12, lineHeight: P.heading },
  block: { gap: P.gap },
  line: { flexDirection: "row", gap: 9 },
  lineText: { fontSize: 14, lineHeight: P.line },
  big: { ...Font.sansSemi, fontSize: 27, lineHeight: P.big },
  detail: { fontSize: 12, lineHeight: P.detail },
  done: { textDecorationLine: "line-through", opacity: 0.55 },
  flex: { flex: 1 },
  tick: { width: 18, height: 18, marginTop: 1, borderRadius: 9, borderWidth: 1.5, borderColor: Palette.fgMuted, alignItems: "center", justifyContent: "center" },
  tickOn: { backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  buttons: { flexDirection: "row", gap: 6 },
  button: { flex: 1, height: P.buttons, borderRadius: Radius.ctl, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 13 },
}));
