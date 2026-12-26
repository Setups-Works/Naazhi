import AsyncStorage from "@react-native-async-storage/async-storage";
import { SAMPLE_CHAT, SAMPLE_HEALTH, SAMPLE_WIDGETS, SAMPLE_YOUDO, WHATS_NEW, type WhatsNewScene } from "@untitled/logic/whatsNew";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Animated, Pressable, View } from "react-native";

import { LogoImage } from "@/components/ui/AppLogo";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { GOOGLE_TOOLS, ZOHO_TOOLS } from "@/features/chat/connectors";
import { Thinking } from "@/features/chat/kit/Thinking";
import { GoalsCard } from "@/features/health/DayView";
import { WidgetCard } from "@/features/widgets/WidgetCard";
import { useRuntimePrefs } from "@/lib/preferences";
import { useAppState } from "@/providers/AppState";

const KEY = "naazhi.whatsnew.closed";

/** A picture's repeating steps: they run while Home is on screen, and stand still on the last one when less motion is wanted. */
function useSteps(count: number, ms: number): number {
  const { reduceMotion } = useRuntimePrefs();
  const [step, setStep] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (reduceMotion) return;
      const timer = setInterval(() => setStep((s) => (s + 1) % count), ms);
      return () => clearInterval(timer);
    }, [reduceMotion, count, ms]),
  );
  return reduceMotion ? count - 1 : step;
}

/** Fades and rises in when `on` turns true. */
function Appear({ on, children }: { on: boolean; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    Animated.timing(v, { toValue: on ? 1 : 0, duration: 350, useNativeDriver: true }).start();
  }, [on, v]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>{children}</Animated.View>;
}

const Bubble = ({ mine = false, children }: { mine?: boolean; children: string }) => (
  <View style={[styles.bubble, mine ? styles.mine : null]}>
    <AppText variant="small" color={mine ? Palette.onDark : Palette.fg}>
      {children}
    </AppText>
  </View>
);

function WidgetsScene() {
  const step = useSteps(4, 1300);
  const { face } = SAMPLE_WIDGETS[1]!;
  return <WidgetCard picture size="medium" face={face} ticked={face.blocks[0]!.lines.slice(0, step).map((l) => l.id)} />;
}

const TOOLS = [...GOOGLE_TOOLS, ...ZOHO_TOOLS.filter((t) => ["zoho-mail", "zoho-crm", "zoho-books", "zoho-desk"].includes(t.id))];
const TICKED = ["google-gmail", "google-googlecalendar", "zoho-mail"];
function AppsScene() {
  const on = TICKED.slice(0, useSteps(4, 1100));
  return (
    <View style={styles.tools}>
      {TOOLS.map((t) => (
        <View key={t.id} style={[styles.tool, on.includes(t.id) ? styles.toolOn : null]}>
          <LogoImage name={t.logo} size={15} />
          <AppText variant="small">{t.label}</AppText>
        </View>
      ))}
    </View>
  );
}

function HealthScene() {
  const started = useSteps(3, 1500) > 0;
  return <GoalsCard view={{ ...SAMPLE_HEALTH, rings: SAMPLE_HEALTH.rings.map((r) => ({ ...r, fraction: started ? r.fraction : r.fraction / 3 })) }} />;
}

function YouDoScene() {
  const step = useSteps(4, 1300);
  return (
    <View style={styles.chat}>
      {SAMPLE_YOUDO.map((y, i) => (
        <View key={y.title} style={styles.run}>
          <View style={[styles.runDot, step > i ? styles.runDone : null]}>{step > i ? <Icon name="check" size={11} color={Palette.onDark} /> : null}</View>
          <View style={styles.flex}>
            <AppText variant="small">{y.title}</AppText>
            <AppText variant="label" color={Palette.fgMuted} numberOfLines={1}>
              {step > i ? y.result : y.when}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

function ThinkingScene() {
  const answered = useSteps(4, 1500) >= 2;
  return (
    <View style={styles.chat}>
      <Bubble mine>{SAMPLE_CHAT.question}</Bubble>
      {answered ? (
        <Bubble>{SAMPLE_CHAT.answer}</Bubble>
      ) : (
        <View style={styles.bubble}>
          <Thinking text={SAMPLE_CHAT.thinking} />
        </View>
      )}
    </View>
  );
}

function SubChatScene() {
  const step = useSteps(4, 1500);
  return (
    <View style={styles.chat}>
      <Bubble>{SAMPLE_CHAT.answer}</Bubble>
      <Appear on={step >= 1}>
        <View style={styles.branch}>
          <View style={styles.branchHead}>
            <Icon name="code-branch" size={12} color={Palette.fgMuted} />
            <AppText variant="label" color={Palette.fgMuted}>
              Sub chat
            </AppText>
          </View>
          <Bubble mine>{SAMPLE_CHAT.branch}</Bubble>
          <Appear on={step >= 2}>
            <Bubble>{SAMPLE_CHAT.branchAnswer}</Bubble>
          </Appear>
        </View>
      </Appear>
    </View>
  );
}

const SCENES: Record<WhatsNewScene, { Picture: () => ReactNode }> = {
  widgets: { Picture: WidgetsScene },
  apps: { Picture: AppsScene },
  youdo: { Picture: YouDoScene },
  health: { Picture: HealthScene },
  thinking: { Picture: ThinkingScene },
  subchat: { Picture: SubChatScene },
};

/** What is new, at the top of Home: one line that opens into the web's slides, drawn from the app's own parts. Closing it hides it until there is something newer. */
export function WhatsNewCard() {
  const { preferences } = useAppState();
  const [closed, setClosed] = useState<string | null>(null);
  const [wide, setWide] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => {
    void AsyncStorage.getItem(KEY)
      .then((v) => setClosed(v ?? ""))
      .catch(() => setClosed(""));
  }, []);
  // Nothing until the stored answer is read, so a closed card never flashes.
  if (closed === null || closed === WHATS_NEW.id || !preferences.homeAnnouncements) return null;
  const n = WHATS_NEW.slides.length;
  const s = WHATS_NEW.slides[at]!;
  const { Picture } = SCENES[s.scene];
  const close = () => {
    setClosed(WHATS_NEW.id);
    void AsyncStorage.setItem(KEY, WHATS_NEW.id).catch(() => undefined);
  };
  if (!wide)
    return (
      <View style={styles.line}>
        <Pressable accessibilityRole="button" accessibilityLabel={`What’s new: ${s.title}, and ${n - 1} more`} onPress={() => setWide(true)} style={styles.lineOpen}>
          <Icon name="wand-magic-sparkles" size={13} color={Palette.fgMuted} />
          <AppText variant="small" color={Palette.fg} numberOfLines={1} style={styles.flex}>
            What’s new: {s.title}
          </AppText>
          <Icon name="chevron-right" size={13} color={Palette.fgSubtle} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close what’s new" onPress={close} style={styles.lineClose}>
          <Icon name="xmark" size={13} color={Palette.fgSubtle} />
        </Pressable>
      </View>
    );
  return (
    <View style={styles.card}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.picture}>
        <Picture key={s.scene} />
      </View>
      <View style={styles.words}>
        <View style={styles.head}>
          <AppText variant="label" color={Palette.fgSubtle} style={styles.flex}>
            What’s new
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close what’s new"
            hitSlop={12}
            onPress={close}
          >
            <Icon name="xmark" size={14} color={Palette.fgSubtle} />
          </Pressable>
        </View>
        <AppText variant="heading" accessibilityRole="header">
          {s.title}
        </AppText>
        <AppText variant="small" color={Palette.fgMuted}>
          {s.body}
        </AppText>
        <View style={styles.foot}>
          <Button title={s.action} onPress={() => router.navigate(s.app as Href)} style={styles.button} />
          <View style={styles.flex} />
          <Pressable accessibilityRole="button" accessibilityLabel="Previous" onPress={() => setAt((at + n - 1) % n)} style={styles.arrow}>
            <Icon name="arrow-left" size={15} color={Palette.fgMuted} />
          </Pressable>
          <AppText variant="small" color={Palette.fgSubtle}>
            {at + 1} of {n}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel="Next" onPress={() => setAt((at + 1) % n)} style={styles.arrow}>
            <Icon name="arrow-right" size={15} color={Palette.fgMuted} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  line: { flexDirection: "row", alignItems: "center", borderRadius: Radius.r2, backgroundColor: Palette.surfaceMuted },
  lineOpen: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 12 },
  lineClose: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  card: { borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface, overflow: "hidden" },
  picture: { height: 236, backgroundColor: Palette.surfaceMuted, borderBottomWidth: 1, borderBottomColor: Palette.line, padding: Space.md, justifyContent: "center", overflow: "hidden" },
  words: { padding: Space.md, gap: 6 },
  head: { flexDirection: "row", alignItems: "center" },
  foot: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  button: { minHeight: 40 },
  arrow: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1 },
  chat: { gap: 8 },
  bubble: { alignSelf: "flex-start", maxWidth: "90%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  mine: { alignSelf: "flex-end", backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  branch: { gap: 6, marginLeft: 14, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: Palette.lineStrong },
  branchHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  run: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  runDot: { width: 22, height: 22, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.lineStrong, alignItems: "center", justifyContent: "center" },
  runDone: { backgroundColor: Palette.fillDark, borderColor: Palette.fillDark },
  tools: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  tool: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 36, paddingHorizontal: 12, borderRadius: Radius.pill, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  toolOn: { borderColor: Palette.fg },
}));
