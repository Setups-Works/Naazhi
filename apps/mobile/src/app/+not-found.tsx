import { router } from "expo-router";

import { EmptyState } from "@/components/ui/States";
import { Screen } from "@/components/ui/Screen";

/** A link the app has no screen for: say so in the app's own look, with a way on. */
export default function NotFound() {
  return (
    <Screen fit>
      <EmptyState icon="compass" title="This page isn’t here" hint="The link may be old, or it opens something that has moved." action={{ title: "Go to Home", onPress: () => router.replace("/") }} />
    </Screen>
  );
}
