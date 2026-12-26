import { youDoNext, youDoWhen } from "@untitled/logic/youdo";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { ShownEmpty, ShownGroup, ShownMenu, ShownRow } from "./ShownGroup";
import { AppText } from "@/components/ui/AppText";
import { Palette } from "@/constants/theme";
import { hasResult, openResult, useYouDoActions, useYouDos } from "@/features/youdo/queries";

/** The person's YouDos in a chat: switch them on or off, run one now, and see how much of the month is left. */
export function YouDoShown() {
  const q = useYouDos();
  const [error, setError] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const { toggle, run } = useYouDoActions(setError);
  const u = q.data?.usage;
  const settings = () => router.navigate({ pathname: "/profile", params: { section: "youdo" } });
  const menu = q.data?.items.find((y) => y.id === menuId);
  return (
    <ShownGroup tone="amber" icon="bolt" title="Your YouDos" openLabel="Open YouDo" onOpen={settings} note={u ? `${u.running} of ${u.max_running} running · ${u.runs} of ${u.max_runs} runs this month` : undefined}>
      {q.isPending ? <ShownEmpty>Loading…</ShownEmpty> : null}
      {q.isError ? <ShownEmpty>Couldn’t load your YouDos.</ShownEmpty> : null}
      {q.data?.items.length === 0 ? <ShownEmpty>None yet. Say what Naazhi should do, and when.</ShownEmpty> : null}
      {q.data?.items.map((y) => (
        <ShownRow key={y.id} label={`Open ${y.title}`} onPress={() => (hasResult(y.last_run) ? openResult(y.last_run) : settings())} onMore={() => setMenuId(y.id)}>
          <View>
            <AppText variant="bodyStrong" numberOfLines={2}>
              {y.title}
            </AppText>
            <AppText variant="small" color={Palette.fgSubtle}>
              {run.isPending && run.variables === y.id ? "Running…" : `${youDoWhen(y)} · ${youDoNext(y)}`}
            </AppText>
          </View>
        </ShownRow>
      ))}
      {error ? <ShownEmpty>{error}</ShownEmpty> : null}
      {menu ? (
        <ShownMenu
          title={menu.title}
          onClose={() => setMenuId(null)}
          choices={[
            { icon: "bolt", label: "Run now", onPress: () => run.mutate(menu.id) },
            { icon: menu.enabled ? "pause" : "play", label: menu.enabled ? "Pause" : "Switch on", onPress: () => toggle.mutate({ id: menu.id, on: !menu.enabled }) },
            { icon: "pen", label: "Change it in Settings", onPress: settings },
          ]}
        />
      ) : null}
    </ShownGroup>
  );
}
