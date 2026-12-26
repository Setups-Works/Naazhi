import { widgetSays } from "@untitled/logic/customWidgets";
import { router } from "expo-router";
import { View } from "react-native";

import { ShownEmpty, ShownGroup, ShownRow } from "./ShownGroup";
import { AppText } from "@/components/ui/AppText";
import { Palette } from "@/constants/theme";
import { useWidgets } from "@/features/widgets/queries";

const open = () => router.navigate({ pathname: "/workspace", params: { view: "workspace" } });

/** The person's own widgets in a chat; Workspace is where they are changed. */
export function WidgetsShown() {
  const q = useWidgets();
  return (
    <ShownGroup tone="green" icon="table-columns" title="Your widgets" openLabel="Open widgets" onOpen={open}>
      {q.isPending ? <ShownEmpty>Loading…</ShownEmpty> : null}
      {q.isError ? <ShownEmpty>Couldn’t load your widgets.</ShownEmpty> : null}
      {q.data?.length === 0 ? <ShownEmpty>None yet. Say what one should show.</ShownEmpty> : null}
      {q.data?.map((w) => (
        <ShownRow key={w.id} label={`Open ${w.title}`} onPress={open}>
          <View>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {w.title}
            </AppText>
            <AppText variant="small" color={Palette.fgSubtle}>
              {widgetSays(w)}
            </AppText>
          </View>
        </ShownRow>
      ))}
    </ShownGroup>
  );
}
