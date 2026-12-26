import { Pressable, TextInput, View } from "react-native";

import { Icon } from "./Icon";
import { Font, Palette, Radius, themedStyles } from "@/constants/theme";

/** The search box above a list: one line, no label above it, and a cross to clear what was typed. */
export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.box}>
      <Icon name="magnifying-glass" size={15} color={Palette.fgSubtle} />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={Palette.fgFaint}
        selectionColor={Palette.greenFg}
        returnKeyType="search"
        autoCorrect={false}
        style={styles.input}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12} onPress={() => onChange("")}>
          <Icon name="xmark" size={15} color={Palette.fgSubtle} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  box: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: Radius.r1, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  input: { flex: 1, minHeight: 42, paddingVertical: 0, color: Palette.fg, ...Font.sans, fontSize: 15 },
}));
