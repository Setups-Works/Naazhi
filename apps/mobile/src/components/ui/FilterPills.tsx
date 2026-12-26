import { Pressable, ScrollView } from "react-native";

import { AppText } from "./AppText";
import { usePagerLock } from "./PagerLock";
import { Palette, Radius, themedStyles } from "@/constants/theme";

export type PillOption<T extends string> = { key: T; label: string; count?: number };

/** One line of filters that scrolls sideways (the web's `FilterPills`): ink on the current one, plain text on the rest. */
export function FilterPills<T extends string>({ label, options, value, onChange }: { label: string; options: PillOption<T>[]; value: T; onChange: (key: T) => void }) {
  const lock = usePagerLock();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      contentContainerStyle={styles.row}
      onTouchStart={() => lock(true)}
      onTouchEnd={() => lock(false)}
      onTouchCancel={() => lock(false)}
      style={styles.scroll}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityLabel={o.count ? `${o.label}, ${o.count}` : o.label}
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [styles.pill, on ? styles.on : null, pressed && !on ? styles.pressed : null]}
          >
            <AppText variant="body" color={on ? Palette.onDark : Palette.fgMuted} style={styles.text}>
              {o.label}
              {o.count ? `  ${o.count}` : ""}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  scroll: { flexGrow: 0 },
  row: { gap: 4 },
  pill: { minHeight: 36, justifyContent: "center", paddingHorizontal: 14, borderRadius: Radius.pill },
  on: { backgroundColor: Palette.fillDark },
  pressed: { backgroundColor: Palette.surfaceMuted },
  text: { fontSize: 14, lineHeight: 20 },
}));
