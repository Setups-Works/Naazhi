import { useState } from "react";
import { Pressable, Share, View } from "react-native";

import { Icon, type IconName } from "@/components/ui/Icon";
import { AppText } from "@/components/ui/AppText";
import { Palette, Radius, themedStyles } from "@/constants/theme";

/** Small buttons under a message: share or keep an answer, go on from it in a sub chat, have the latest one written again, or edit your last message. */
export function ChatReplyActions({ text, onSaveNote, onRedo, onEdit, onBranch }: { text?: string; onSaveNote?: (text: string) => Promise<boolean>; onRedo?: () => void; onEdit?: () => void; onBranch?: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <View style={styles.row}>
      {text ? <Action icon="share-nodes" label="Share answer" onPress={() => void Share.share({ message: text }).catch(() => undefined)} /> : null}
      {text && onSaveNote ? <Action icon={saved ? "check" : "note-sticky"} label={saved ? "Saved to notes" : "Save to a note"} disabled={saved} onPress={() => void onSaveNote(text).then(setSaved)} /> : null}
      {onRedo ? <Action icon="rotate-right" label="Write this answer again" onPress={onRedo} /> : null}
      {onBranch ? <Action icon="code-branch" label="Start a sub chat from here" onPress={onBranch} /> : null}
      {onEdit ? <Action icon="pen" label="Edit your message" onPress={onEdit} onDark /> : null}
    </View>
  );
}

function Action({ icon, label, onPress, onDark, disabled }: { icon: IconName; label: string; onPress: () => void; onDark?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6} style={styles.action}>
      <Icon name={icon} size={14} color={onDark ? Palette.onDark : Palette.fgSubtle} />
    </Pressable>
  );
}

/** Suggested next messages under the answer that just arrived; one tap sends it. */
export function ChatFollowUps({ items, disabled, onPick }: { items: string[]; disabled: boolean; onPick: (text: string) => void }) {
  return (
    <View style={styles.chips} accessibilityLabel="Suggested replies">
      {items.map((t) => (
        <Pressable key={t} accessibilityRole="button" disabled={disabled} onPress={() => onPick(t)} style={({ pressed }) => [styles.chip, pressed ? styles.pressed : null]}>
          <AppText variant="small" color={Palette.fgMuted}>
            {t}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: "row", gap: 4, marginLeft: -7 },
  action: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 6 },
  chip: { minHeight: 40, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  pressed: { backgroundColor: Palette.surfaceMuted },
}));
