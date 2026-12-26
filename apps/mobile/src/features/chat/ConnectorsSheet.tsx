import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { GOOGLE_TOOLS, useConnectors, ZOHO_TOOLS, type Connector } from "./connectors";
import { AppLogo, LogoImage, type LogoName } from "@/components/ui/AppLogo";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { useConnectGoogle, useGoogleStatus } from "@/features/integrations/connect";
import { useConnectZoho, useZohoStatus, ZOHO_START } from "@/features/integrations/zoho";
import { errorMessage } from "@/lib/api";

/** Under its own heading "Zoho Mail" is just "Mail". */
const shortName = (label: string) => label.replace(/^(Zoho|Google) /, "");

type ServiceProps = {
  name: string;
  logo: LogoName;
  /** Everything it offers; the connected ones can be ticked, the others added. */
  tools: Connector[];
  connected: Connector[];
  /** False when this server has no key for it: the list still shows what there is. */
  offered: boolean;
  note: string;
  busy: boolean;
  onConnect: () => void;
  onAdd: (c: Connector) => void;
  picked: string[];
  onToggle: (label: string) => void;
};

function Service({ name, logo, tools, connected, offered, note, busy, onConnect, onAdd, picked, onToggle }: ServiceProps) {
  return (
    <View style={styles.service}>
      <View style={styles.row}>
        <AppLogo name={logo} size={32} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{name}</AppText>
          <AppText variant="small" color={Palette.fgSubtle}>
            {!offered ? "Not set up on this server yet" : connected.length ? "Tick an app to use it in this message" : note}
          </AppText>
        </View>
        {offered && !connected.length ? <Button title="Connect" kind="secondary" loading={busy} onPress={onConnect} style={styles.connect} /> : null}
      </View>
      <View style={styles.tools}>
        {tools.map((c) => {
          const on = connected.some((x) => x.id === c.id);
          const chosen = on && picked.includes(c.label);
          return (
            <Pressable
              key={c.id}
              accessibilityRole={on ? "checkbox" : "button"}
              accessibilityLabel={on ? c.label : offered ? `Add ${c.label}` : `${c.label}, not set up on this server yet`}
              accessibilityState={on ? { checked: chosen } : { disabled: !offered || busy }}
              disabled={!on && (!offered || busy)}
              hitSlop={3}
              onPress={() => (on ? onToggle(c.label) : onAdd(c))}
              style={({ pressed }) => [styles.tool, chosen || pressed ? styles.on : null]}
            >
              <LogoImage name={c.logo} size={16} />
              <AppText variant="small" color={offered ? Palette.fg : Palette.fgSubtle}>
                {shortName(c.label)}
              </AppText>
              {chosen ? <Icon name="check" size={11} color={Palette.fg} /> : !on && offered ? <Icon name="plus" size={11} color={Palette.fgSubtle} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The apps chat can use, one tap from the message box: every Google and Zoho tool is listed; tick a connected one for this message, or add another here. */
export function ConnectorsButton({ picked, onToggle }: { picked: string[]; onToggle: (label: string) => void }) {
  const [open, setOpen] = useState(false);
  const google = useGoogleStatus();
  const zoho = useZohoStatus();
  const connectGoogle = useConnectGoogle();
  const connectZoho = useConnectZoho();
  const all = useConnectors();
  const failed = connectGoogle.error ?? connectZoho.error;
  const waiting = google.isPending || zoho.isPending;
  const unread = google.isError || zoho.isError;
  /** The sign-in opens in its own sheet, so this one closes first. */
  const away = (go: () => void) => {
    setOpen(false);
    go();
  };
  const addGoogle = () => away(() => connectGoogle.mutate());
  // Zoho's page grants a whole set at a time, so the ones already connected are asked for again with the new one.
  const addZoho = (ids: string[]) => away(() => connectZoho.mutate([...new Set([...(zoho.data?.connected ? zoho.data.services : []), ...ids])]));
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Connected apps${picked.length ? `: ${picked.join(", ")} in this message` : ""}`} hitSlop={4} onPress={() => setOpen(true)} style={styles.button}>
        <Icon name="plug" size={18} color={failed ? Palette.clayFg : Palette.fgMuted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Connected apps">
        {failed ? <Banner kind="error">{errorMessage(failed, "Couldn’t start the sign-in.")}</Banner> : null}
        {waiting ? <ActivityIndicator color={Palette.fgSubtle} /> : null}
        {unread ? <AppText variant="small">Your apps could not be loaded. Close this and try again.</AppText> : null}
        {google.data ? (
          <Service name="Google Workspace" logo="google" note="One sign-in adds all three" tools={GOOGLE_TOOLS} connected={all.filter((c) => c.id.startsWith("google-"))} offered={google.data.configured} busy={connectGoogle.isPending} onConnect={addGoogle} onAdd={addGoogle} picked={picked} onToggle={onToggle} />
        ) : null}
        {zoho.data ? (
          <Service name="Zoho" logo="zoho" note="Connect the usual ones, or add just what you use" tools={ZOHO_TOOLS} connected={all.filter((c) => c.id.startsWith("zoho-"))} offered={zoho.data.configured} busy={connectZoho.isPending} onConnect={() => addZoho(ZOHO_START)} onAdd={(c) => addZoho([c.id.replace("zoho-", "")])} picked={picked} onToggle={onToggle} />
        ) : null}
        <Button title="Manage apps in Settings" kind="secondary" onPress={() => away(() => router.navigate({ pathname: "/profile", params: { section: all.some((c) => c.id.startsWith("google-")) || !zoho.data?.connected ? "google" : "zoho" } }))} />
      </Sheet>
    </>
  );
}

const styles = themedStyles(() => ({
  button: { width: 38, height: 38, borderRadius: Radius.pill, alignItems: "center", justifyContent: "center" },
  service: { gap: Space.sm, paddingBottom: Space.md, borderBottomWidth: 1, borderBottomColor: Palette.line },
  row: { flexDirection: "row", alignItems: "center", gap: Space.md, minHeight: 44 },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tool: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 38, paddingHorizontal: 12, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.line },
  on: { backgroundColor: Palette.surfaceMuted, borderColor: Palette.fg },
  connect: { minHeight: 40 },
  flex: { flex: 1 },
}));
