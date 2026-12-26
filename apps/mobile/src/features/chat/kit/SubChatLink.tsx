import { Pressable } from "react-native";

import { prettyTitle } from "../text";
import type { Chat } from "../types";
import { AppText } from "@/components/ui/AppText";
import { Icon } from "@/components/ui/Icon";
import { Palette, Radius, themedStyles } from "@/constants/theme";

/** A way to a linked chat: back to the main one from a sub chat, or to a sub chat from the answer it started from. */
export function SubChatLink({ chat, back = false, onOpen }: { chat: Chat; back?: boolean; onOpen: (id: string) => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => onOpen(chat.id)} style={({ pressed }) => [styles.link, pressed ? styles.pressed : null]}>
      <Icon name={back ? "arrow-left" : "code-branch"} size={13} color={Palette.fgSubtle} />
      <AppText variant="small" color={Palette.fgMuted} numberOfLines={1} style={styles.text}>
        {back ? `Sub chat of ${prettyTitle(chat.title)}` : prettyTitle(chat.title)}
      </AppText>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  link: { alignSelf: "flex-start", maxWidth: "100%", minHeight: 36, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.line },
  pressed: { backgroundColor: Palette.surfaceMuted },
  text: { flexShrink: 1 },
}));
