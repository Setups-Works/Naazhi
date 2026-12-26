import { fileSizeLabel, fileTypeLabel } from "@untitled/logic";
import { Image } from "expo-image";
import { Linking, Pressable, View } from "react-native";

import type { LibraryFile } from "./queries";
import { AppText } from "@/components/ui/AppText";
import { AudioAttachment } from "@/components/ui/AttachmentGallery";
import { Banner } from "@/components/ui/Banner";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";

const PLACE: Record<LibraryFile["source"], string> = { note: "Go to the note", journal: "Go to the journal entry", chat: "Go to the chat" };

/** One file: a look at it (or its player), then everything you can do with it. */
export function FileSheet({
  file,
  uri,
  error,
  onGo,
  onRename,
  onDelete,
  onClose,
}: {
  file: LibraryFile | null;
  uri: string | undefined;
  error: string;
  onGo: () => void;
  onRename: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={file !== null} onClose={onClose} title={file?.att.name}>
      {file ? (
        <View style={styles.wrap}>
          <AppText variant="small" color={Palette.fgSubtle}>
            {fileTypeLabel(file.att)} · {fileSizeLabel(file.att.size)} · {file.label}
          </AppText>
          {error ? <Banner kind="error">{error}</Banner> : null}
          {file.att.type.startsWith("image/") && uri ? <Image source={{ uri }} style={styles.image} contentFit="contain" accessibilityLabel={file.att.name} /> : null}
          {file.att.type.startsWith("audio/") ? <AudioAttachment uri={uri ?? null} name={file.att.name} failed={false} bare /> : null}
          <View>
            <Action icon="arrow-up-right-from-square" title="Open file" disabled={!uri} onPress={() => uri && void Linking.openURL(uri)} />
            <Action icon="arrow-right" title={PLACE[file.source]} onPress={onGo} />
            <Action icon="pen" title="Rename" onPress={onRename} />
            <Action icon="trash" title="Delete" danger onPress={onDelete} />
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

function Action({ icon, title, onPress, danger, disabled }: { icon: IconName; title: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.action, disabled ? styles.disabled : null]}>
      <Icon name={icon} size={16} color={danger ? Palette.clayFg : Palette.fgSubtle} />
      <AppText variant="body" color={danger ? Palette.clayFg : Palette.fg}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  wrap: { gap: Space.md },
  image: { width: "100%", height: 280, borderRadius: Radius.r1, backgroundColor: Palette.surfaceMuted },
  action: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 4 },
  disabled: { opacity: 0.45 },
}));
