import { useState } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { Palette } from "@/constants/theme";

/** The person's last message, open for changes. Sending it again replaces the answer it had. */
export function EditMessageSheet({ initial, busy, onClose, onSend }: { initial: string; busy: boolean; onClose: () => void; onSend: (text: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <Sheet visible onClose={onClose} title="Edit your message">
      <View style={{ gap: 14 }}>
        <TextField label="Message" value={text} onChangeText={setText} multiline maxLength={10_000} autoFocus />
        <AppText variant="small" color={Palette.fgSubtle}>
          The answer is written again and replaces the one it has.
        </AppText>
        <Button title="Send again" loading={busy} disabled={!text.trim()} onPress={() => onSend(text.trim())} />
      </View>
    </Sheet>
  );
}
