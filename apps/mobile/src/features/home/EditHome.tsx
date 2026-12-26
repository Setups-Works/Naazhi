import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Icon } from "@/components/ui/Icon";
import { ReorderableList } from "@/components/ui/ReorderableList";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import type { HomeArrangement } from "./useHomeOrder";

const NAMES: Record<string, string> = { today: "Your day", recent: "Jump back in", journal: "Journal", health: "Health", reader: "Reader", insights: "Personality insights" };

/** Home while it is being arranged: every section as one short row to drag by its grip, or to hide. */
export function EditHome({ arrangement, onChange }: { arrangement: HomeArrangement; onChange: (next: HomeArrangement) => void }) {
  const { order, hidden } = arrangement;
  return (
    <View style={styles.wrap}>
      <AppText variant="small" color={Palette.fgMuted}>
        Drag a section to move it, or hide what you don’t use. This is saved on this device.
      </AppText>
      <ReorderableList
        gap={Space.sm}
        onReorder={(next) => onChange({ order: next, hidden })}
        items={order.map((id) => {
          const name = NAMES[id] ?? id;
          const off = hidden.includes(id);
          return {
            id,
            label: name,
            node: (handle: ReactNode) => (
              <View style={styles.row}>
                {handle}
                <AppText variant="bodyStrong" color={off ? Palette.fgFaint : Palette.fg} style={styles.name}>
                  {name}
                </AppText>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={`Show ${name}`}
                  accessibilityState={{ checked: !off }}
                  hitSlop={6}
                  onPress={() => onChange({ order, hidden: off ? hidden.filter((x) => x !== id) : [...hidden, id] })}
                  style={styles.show}
                >
                  <Icon name={off ? "eye-slash" : "eye"} size={14} color={Palette.fgMuted} />
                  <AppText variant="small" color={Palette.fgMuted}>
                    {off ? "Hidden" : "Shown"}
                  </AppText>
                </Pressable>
              </View>
            ),
          };
        })}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: { gap: Space.md },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: Space.sm, paddingHorizontal: Space.md, borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  name: { flex: 1 },
  show: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: Radius.r2, backgroundColor: Palette.surfaceMuted },
}));
