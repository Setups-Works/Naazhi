import type { Tone } from "@untitled/types";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppLogo, type LogoName } from "@/components/ui/AppLogo";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Palette, Radius, Space, themedStyles, Neutral } from "@/constants/theme";

/**
 * One group of cards a chat reply asked the app to show: a tinted glass card with a title, the items, and an Open button that goes to
 * the real screen. The tint is the one that area wears everywhere (journal violet, to-dos amber, notes blue, health mint).
 */
export function ShownGroup({
  tone,
  icon,
  logo,
  title,
  openLabel,
  onOpen,
  note,
  children,
}: {
  tone: Tone;
  icon: IconName;
  /** The app's logo, drawn in place of the icon. */
  logo?: LogoName;
  title: string;
  openLabel: string;
  onOpen: () => void;
  /** A small line under the items, for example "2 more". */
  note?: string;
  children: ReactNode;
}) {
  const t = Neutral;
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        {logo ? (
          <AppLogo name={logo} size={28} />
        ) : (
          <View style={[styles.badge, { borderColor: t.line }]}>
            <Icon name={icon} size={13} color={t.fg} />
          </View>
        )}
        <AppText variant="label" color={t.fg}>
          {title}
        </AppText>
      </View>
      <View style={styles.rows}>{children}</View>
      {note ? <AppText variant="small">{note}</AppText> : null}
      <Button title={openLabel} kind="secondary" onPress={onOpen} />
    </Card>
  );
}

/** One row: a glass strip with the item's text; tapping it opens that item. `before` is a tick, `onMore` adds a button for its menu. */
export function ShownRow({ label, onPress, children, before, onMore }: { label: string; onPress: () => void; children: ReactNode; before?: ReactNode; onMore?: () => void }) {
  const text = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [before || onMore ? styles.rowText : styles.row, pressed ? styles.pressed : null]}
    >
      {children}
    </Pressable>
  );
  if (!before && !onMore) return text;
  return (
    <View style={styles.rowLine}>
      {before}
      {text}
      {onMore ? (
        <Pressable accessibilityRole="button" accessibilityLabel={label.replace(/^Open/, "Options for")} onPress={onMore} style={styles.side}>
          <Icon name="ellipsis" size={16} color={Palette.fgMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The round tick before a to-do. */
export function ShownTick({ done, label, onPress }: { done: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={label} onPress={onPress} style={styles.side}>
      <View style={[styles.tick, done ? styles.tickOn : null]}>{done ? <Icon name="check" size={11} color={Palette.onDark} /> : null}</View>
    </Pressable>
  );
}

/** What can be done with one item, in a sheet. */
export function ShownMenu({ title, onClose, choices }: { title: string; onClose: () => void; choices: { icon: IconName; label: string; danger?: boolean; onPress: () => void }[] }) {
  return (
    <Sheet visible onClose={onClose} title={title}>
      {choices.map((c) => (
        <Pressable
          key={c.label}
          accessibilityRole="button"
          onPress={() => {
            onClose();
            c.onPress();
          }}
          style={styles.choice}
        >
          <Icon name={c.icon} size={16} color={c.danger ? Palette.clayFg : Palette.fgSubtle} />
          <AppText variant="body" color={c.danger ? Palette.clayFg : Palette.fg}>
            {c.label}
          </AppText>
        </Pressable>
      ))}
    </Sheet>
  );
}

export const ShownEmpty = ({ children }: { children: string }) => (
  <View style={styles.row}>
    <AppText variant="small">{children}</AppText>
  </View>
);

const styles = themedStyles(() => ({
  card: { gap: Space.sm, padding: Space.md, borderRadius: Radius.r3 },
  head: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  badge: {
    width: 26,
    height: 26,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Palette.glassHi,
    borderWidth: 1,
  },
  rows: { gap: Space.sm },
  row: { gap: 2, paddingHorizontal: Space.md, paddingVertical: Space.sm, borderRadius: Radius.r2, backgroundColor: Palette.glassHi },
  rowLine: { flexDirection: "row", alignItems: "center", borderRadius: Radius.r2, backgroundColor: Palette.glassHi },
  rowText: { flex: 1, gap: 2, paddingHorizontal: Space.sm, paddingVertical: Space.sm, borderRadius: Radius.r2 },
  side: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tick: { width: 22, height: 22, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.lineStrong, alignItems: "center", justifyContent: "center" },
  tickOn: { backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  choice: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48 },
  pressed: { opacity: 0.8 },
}));
