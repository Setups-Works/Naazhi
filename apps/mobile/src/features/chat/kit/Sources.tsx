import { sourceHost, type WebSource, type WebStep } from "@untitled/validation";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Icon } from "@/components/ui/Icon";
import { Palette, Radius, Tints, themedStyles, toneAt } from "@/constants/theme";
import { mobileEnv } from "@/config/env";
import { useSessionCookie } from "@/hooks/useSessionCookie";
import { openWeb } from "@/lib/webSheet";

/** Every site keeps its own tint, so the same one is easy to spot again. */
const toneOf = (host: string) => toneAt([...host].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7));

/** The site's icon, or its first letter when it has none. The icon comes through our server, so the site never learns who reads the answer. */
function Mark({ host, small }: { host: string; small?: boolean }) {
  const tint = Tints[toneOf(host)];
  const cookie = useSessionCookie();
  const [loaded, setLoaded] = useState(false);
  return (
    <View style={[styles.mark, small ? styles.markSmall : null, { backgroundColor: tint.bg, borderColor: tint.line }]}>
      <AppText variant="small" color={tint.fg} style={small ? styles.letterSmall : styles.letter}>
        {loaded ? "" : host[0]?.toUpperCase()}
      </AppText>
      {cookie ? <Image source={{ uri: `${mobileEnv.apiBaseUrl}/api/v1/site-icon?host=${encodeURIComponent(host)}`, headers: { Cookie: cookie } }} contentFit="contain" onLoad={() => setLoaded(true)} style={[styles.icon, small ? styles.iconSmall : null]} /> : null}
    </View>
  );
}

/** The web pages behind an answer: a row of round marks; a tap shows the page's card, and a tap on the card opens it. Their numbers are the ones in the text. */
export function Sources({ sources }: { sources: readonly WebSource[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!sources.length) return null;
  const shown = open === null ? undefined : sources[open];
  return (
    <View style={styles.wrap} accessibilityLabel="Sources">
      <View style={styles.marks}>
        {sources.map((s, i) => {
          const host = sourceHost(s.url);
          return (
            <Pressable
              key={s.url}
              accessibilityRole="button"
              accessibilityLabel={`Source ${i + 1}: ${s.title}, ${host}`}
              accessibilityState={{ expanded: open === i }}
              hitSlop={4}
              onPress={() => setOpen(open === i ? null : i)}
              style={[styles.ring, open === i ? styles.ringOn : null]}
            >
              <Mark host={host} />
            </Pressable>
          );
        })}
        <AppText variant="small" color={Palette.fgSubtle}>
          {sources.length} {sources.length === 1 ? "source" : "sources"}
        </AppText>
      </View>
      {shown ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`Open ${shown.title}`} onPress={() => openWeb(shown.url)} style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}>
          <View style={styles.foot}>
            <Mark host={sourceHost(shown.url)} small />
            <AppText variant="small" color={Palette.fgSubtle} numberOfLines={1} style={styles.host}>
              {sourceHost(shown.url)}
            </AppText>
            <Icon name="arrow-up-right-from-square" size={12} color={Palette.fgSubtle} />
          </View>
          <AppText variant="bodyStrong" numberOfLines={3}>
            {shown.title}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const SHOWN = 4;

/** What the assistant is looking up right now, while its answer is on the way; one line once the answer is being written. */
export function WebSteps({ steps, writing }: { steps: readonly WebStep[]; writing: boolean }) {
  if (!steps.length) return null;
  const pages = steps.filter((s) => "read" in s).length;
  const lines = writing
    ? [{ icon: "magnifying-glass" as const, text: pages ? `Read ${pages} ${pages === 1 ? "page" : "pages"}` : "Searched the web" }]
    : steps.slice(-SHOWN).map((s) => ("read" in s ? { icon: "book-open" as const, text: `Reading ${s.read}` } : { icon: "magnifying-glass" as const, text: `Searching for “${s.search}”` }));
  return (
    <View style={styles.steps} accessibilityLiveRegion="polite">
      {lines.map((l, i) => (
        <View key={i} style={styles.step}>
          <Icon name={l.icon} size={13} color={Palette.fgSubtle} />
          <AppText variant="small" color={i === lines.length - 1 ? Palette.fgMuted : Palette.fgSubtle} numberOfLines={1} style={styles.host}>
            {l.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: { gap: 8, marginTop: 10 },
  marks: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  ring: { padding: 2, borderRadius: Radius.pill, borderWidth: 1.5, borderColor: "transparent" },
  ringOn: { borderColor: Palette.lineStrong },
  card: { gap: 8, padding: 12, borderRadius: Radius.r2, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  pressed: { backgroundColor: Palette.surfaceMuted },
  foot: { flexDirection: "row", alignItems: "center", gap: 8 },
  mark: { width: 32, height: 32, borderRadius: Radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  markSmall: { width: 20, height: 20 },
  icon: { position: "absolute", width: 18, height: 18 },
  iconSmall: { width: 12, height: 12 },
  letter: { fontSize: 13, lineHeight: 17 },
  letterSmall: { fontSize: 11, lineHeight: 14 },
  host: { flex: 1 },
  steps: { gap: 6, marginBottom: 4 },
  step: { flexDirection: "row", alignItems: "center", gap: 8 },
}));
