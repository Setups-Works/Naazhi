import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { WidgetsBoard } from "@/features/widgets/WidgetsBoard";
import { ReaderScreen } from "@/features/rss/ReaderScreen";
import { Palette, themedStyles } from "@/constants/theme";

/**
 * The Workspace tab. The Menu opens it on one page with ?view=workspace (their own widgets) or ?view=reader (the RSS Reader);
 * there is no switch here, because both have their own tile in the Menu.
 */
export function WorkspaceScreen() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <View style={styles.page}>
        {view === "reader" ? (
          <ReaderScreen />
        ) : (
          <WidgetsBoard />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: Palette.page },
  page: { flex: 1 },
}));
