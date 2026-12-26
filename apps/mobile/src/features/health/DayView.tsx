import { fromIso, type HealthCard, type HealthMetric, type HealthOverview, type HealthRing } from "@untitled/logic";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Palette, Radius, Space, themedStyles, Tints } from "@/constants/theme";

const ICON: Record<HealthMetric, IconName> = { steps: "shoe-prints", sleep: "moon", distance: "location-dot", energy: "fire", heart: "heart-pulse", resting: "pulse-line" };

function Rings({ size, stroke, gap, rings }: { size: number; stroke: number; gap: number; rings: Pick<HealthRing, "tone" | "fraction">[] }) {
  const mid = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {rings.flatMap((ring, i) => {
        const r = (size - stroke) / 2 - i * (stroke + gap);
        const c = 2 * Math.PI * r;
        const track = <Circle key={`t${i}`} cx={mid} cy={mid} r={r} fill="none" stroke={Palette.surfaceMuted} strokeWidth={stroke} />;
        if (ring.fraction <= 0) return [track];
        return [
          track,
          <Circle key={`v${i}`} cx={mid} cy={mid} r={r} fill="none" stroke={Tints[ring.tone].fg} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ring.fraction)} transform={`rotate(-90 ${mid} ${mid})`} />,
        ];
      })}
    </Svg>
  );
}

/** Steps outside, sleep inside, with the figures beside them and a plain sentence about the day. */
export function GoalsCard({ view }: { view: HealthOverview }) {
  return (
    <Card>
      <View style={styles.goals}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Rings size={148} stroke={13} gap={5} rings={view.rings} />
        </View>
        <View style={styles.legend}>
          {view.rings.map((r) => (
            <View key={r.metric} accessible accessibilityLabel={`${r.label}, ${r.value ?? "no data"}, goal ${r.goal}`}>
              <View style={styles.name}>
                <View style={[styles.dot, { backgroundColor: Tints[r.tone].fg }]} />
                <AppText variant="small" color={Palette.fgMuted}>
                  {r.label}
                </AppText>
              </View>
              <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit>
                {r.value ?? "No data"}
              </AppText>
              <AppText variant="small" color={Palette.fgSubtle}>
                {r.value ? `${Math.round(r.fraction * 100)}% of ${r.goal}` : `Goal ${r.goal}`}
              </AppText>
            </View>
          ))}
        </View>
      </View>
      <AppText variant="small" style={styles.insight}>
        {view.insight}
      </AppText>
    </Card>
  );
}

/** The week as small rings: tap a day to see it. */
export function WeekStrip({ view, day, onPick }: { view: HealthOverview; day: string; onPick: (iso: string) => void }) {
  return (
    <View style={styles.strip}>
      {view.strip.map((d) => {
        const on = d.day === day;
        const date = fromIso(d.day);
        return (
          <Pressable
            key={d.day}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}${d.recorded ? "" : ", nothing recorded"}`}
            onPress={() => onPick(d.day)}
            style={[styles.stripDay, on ? styles.stripOn : null]}
          >
            <AppText variant="label" color={on ? Palette.fg : Palette.fgSubtle}>
              {date.toLocaleDateString(undefined, { weekday: "narrow" })}
            </AppText>
            <Rings size={34} stroke={3.4} gap={2} rings={[{ tone: "green", fraction: d.steps }, { tone: "violet", fraction: d.sleep }]} />
            <AppText variant="label" color={on ? Palette.fg : Palette.fgSubtle}>
              {date.getDate()}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One figure of the day: what it was, how that compares with usual, and the strip's seven days with the picked one solid. */
export function MetricCard({ card, day, onPress }: { card: HealthCard; day: string; onPress: () => void }) {
  const tint = Tints[card.tone];
  return (
    <Card onPress={onPress} style={styles.fill} accessibilityLabel={`${card.label}, ${card.value ?? "no data"}. ${card.note}. Open details`}>
      <View style={styles.name}>
        <Icon name={ICON[card.metric]} size={15} color={card.metric === "heart" ? undefined : tint.fg} />
        <AppText variant="small" color={Palette.fgMuted} numberOfLines={1} style={styles.fill}>
          {card.label}
        </AppText>
      </View>
      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit style={styles.value}>
        {card.value ?? "No data"}
      </AppText>
      <AppText variant="small" color={Palette.fgSubtle} numberOfLines={2} style={styles.note}>
        {card.note}
      </AppText>
      <View style={styles.bars}>
        {card.points.map((p) => (
          <View key={p.day} style={[styles.bar, { height: `${Math.max((p.share ?? 0) * 100, 8)}%`, backgroundColor: p.share === null ? Palette.surfaceMuted : p.day === day ? tint.fg : tint.line }]} />
        ))}
      </View>
    </Card>
  );
}

const styles = themedStyles(() => ({
  fill: { flex: 1 },
  goals: { flexDirection: "row", alignItems: "center", gap: Space.lg },
  legend: { flex: 1, gap: Space.md },
  name: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 9, height: 9, borderRadius: Radius.pill },
  insight: { marginTop: Space.md, paddingTop: Space.sm, borderTopWidth: 1, borderTopColor: Palette.line },
  strip: { flexDirection: "row", padding: 5, borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface },
  stripDay: { flex: 1, alignItems: "center", gap: 5, paddingVertical: 8, borderRadius: Radius.r2 },
  stripOn: { backgroundColor: Palette.surfaceMuted },
  value: { marginTop: 4 },
  note: { minHeight: 36 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 32, marginTop: 8 },
  bar: { flex: 1, borderRadius: 3 },
}));
