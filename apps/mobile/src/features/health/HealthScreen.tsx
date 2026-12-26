import { Switch } from "@/components/ui/Switch";
import {
  dayRange,
  daysInRange,
  HEALTH_ACTIONS,
  hasReading,
  healthOverview,
  healthPrompt,
  metricsRecorded,
  rangeForDay,
  rangeMeta,
  SOURCE_LABEL,
  summarizeHealth,
  type HealthAction,
  type HealthMetric,
  type HealthRange,
} from "@untitled/logic";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { askChat } from "../chat/handoff";
import { GoalsCard, MetricCard, WeekStrip } from "./DayView";
import { mergeDays } from "./merge";
import { useHealthConnection, useHealthDays } from "./queries";
import { RangeFilter } from "./RangeFilter";
import { healthSource } from "./source";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { AppLogo, type LogoName } from "@/components/ui/AppLogo";
import { Icon, type IconName } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen, type ScreenEdges } from "@/components/ui/Screen";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { Palette, Radius, Space, Tints, themedStyles } from "@/constants/theme";
import { errorMessage } from "@/lib/api";
import { isoDate } from "@/lib/dates";
import { useLayout } from "@/lib/layout";

/** Width at which the ring and the tiles sit side by side (a tablet, or the app running in a desktop browser). */
const WIDE = 760;
const WIDE_COLUMN = 1100;

const ACTION_ICON: Record<HealthAction, IconName> = { ask: "wand-magic-sparkles", journal: "book-open", note: "pen-to-square" };

export function HealthScreen({ edges }: { edges?: ScreenEdges }) {
  const conn = useHealthConnection();
  const daysQ = useHealthDays();
  const { width } = useLayout();
  const wide = width >= WIDE;
  // `/health?d=YYYY-MM-DD` (the link a health note carries) opens that day, also when the screen is already open.
  const { d } = useLocalSearchParams<{ d?: string }>();
  const [range, setRange] = useState<HealthRange>(() => rangeForDay(d, isoDate()));
  const [seenDay, setSeenDay] = useState(d);
  if (d !== seenDay) {
    setSeenDay(d);
    if (d) setRange(rangeForDay(d, isoDate()));
  }
  // Stored data plus what the phone just read, so partial or not-yet-saved data still shows.
  const days = useMemo(() => mergeDays(daysQ.data ?? [], conn.phoneDays), [daysQ.data, conn.phoneDays]);
  const hasData = days.some(hasReading);
  const today = isoDate();
  const meta = rangeMeta(range, today);
  const iso = meta.to;
  const recorded = useMemo(() => metricsRecorded(summarizeHealth(daysInRange(days, range, today))), [days, range, today]);
  const view = useMemo(() => healthOverview(days, iso, today), [days, iso, today]);
  const latest = days[0];
  // Days with any reading get a dot in the calendar.
  const daysWithData = useMemo(() => days.filter(hasReading).map((d) => d.day), [days]);
  const refresh = () => void conn.refresh().catch(() => undefined);
  // Hands the numbers to the chat: it answers, or drafts a journal entry or note that you confirm there.
  const openMetric = (metric: HealthMetric) => router.push({ pathname: "/health/[metric]", params: { metric, range: "week" } });
  const toChat = (action: HealthAction) => askChat(healthPrompt(action, range));

  return (
    <Screen edges={edges} onRefresh={refresh} refreshing={conn.syncing} contentStyle={wide ? styles.wide : undefined}>
      <PageHeader title="Health" subtitle={latest ? `Synced from ${SOURCE_LABEL[latest.source]}` : "Activity, sleep and heart rate from your phone"} />

      {conn.status === "checking" || (daysQ.isPending && !hasData) ? (
        <LoadingState />
      ) : !hasData && conn.status === "unsupported" ? (
        <EmptyState
          icon="heart-pulse"
          title="Health isn’t available here"
          hint={
            healthSource
              ? `${healthSource.name} isn’t available on this device. Sync from another phone and it shows up here.`
              : "Open the app on your iPhone or Android phone to connect your health data. It then appears here on the web too."
          }
        />
      ) : !hasData && conn.status === "setup" ? (
        <SetupCard onConnect={() => void conn.connect()} name={healthSource?.name ?? "Health"} logo={healthSource ? (healthSource.id === "healthkit" ? "apple-health" : "health-connect") : null} />
      ) : daysQ.isError && !hasData ? (
        <ErrorState message={errorMessage(daysQ.error)} onRetry={() => void daysQ.refetch()} />
      ) : (
        <View style={styles.stack}>
          <RangeFilter
            value={range}
            onChange={setRange}
            daysWithData={daysWithData}
            count={recorded}
            pills={false}
          />

          {conn.noData && (
            <View style={styles.full}>
              <Banner kind="error">No health data came through. Check that access is allowed, then pull down to sync again.</Banner>
              <Button title="Open permission settings" kind="secondary" icon="gear" onPress={() => healthSource?.openSettings()} />
            </View>
          )}
          {(conn.syncError || daysQ.isError) && hasData && (
            <Banner kind="info">Showing what your phone has. It couldn’t be saved to your account yet, so pull down to try again.</Banner>
          )}

          {!latest ? (
            conn.syncError ? (
              <ErrorState message={errorMessage(conn.syncError, "Couldn’t sync your health data.")} onRetry={refresh} />
            ) : conn.syncing ? (
              <EmptyState icon="rotate" title="Syncing your health data" hint="This only takes a moment." />
            ) : (
              <EmptyState icon="heart-pulse" title="No health data yet" hint="Pull down to sync. If it stays empty, allow access in your phone’s health settings." />
            )
          ) : (
            <>
              <View style={wide ? styles.row : styles.stack}>
                <View style={wide ? styles.fill : undefined}>
                  <GoalsCard view={view} />
                </View>
                <View style={wide ? styles.fill : undefined}>
                  <WeekStrip view={view} day={iso} onPick={(d) => setRange(d === today ? "today" : dayRange(d))} />
                </View>
              </View>
              <View style={styles.tiles}>
                {view.cards.map((c) => (
                  <View key={c.metric} style={wide ? styles.tileWide : styles.tile}>
                    <MetricCard card={c} day={iso} onPress={() => openMetric(c.metric)} />
                  </View>
                ))}
              </View>

              <View style={styles.actions}>
                <AppText variant="label">Use with the assistant</AppText>
                <View style={styles.actionRow}>
                  {HEALTH_ACTIONS.map((a) => (
                    <Button
                      key={a.key}
                      title={a.label}
                      icon={ACTION_ICON[a.key]}
                      kind={a.key === "ask" ? "primary" : "secondary"}
                      onPress={() => toChat(a.key)}
                      style={styles.actionBtn}
                    />
                  ))}
                </View>
              </View>
            </>
          )}

          <SyncToggle
            on={conn.status === "ready"}
            unsupported={conn.status === "unsupported"}
            name={healthSource?.name ?? "Health"}
            onChange={(on) => void conn.setSyncOn(on)}
          />
        </View>
      )}
    </Screen>
  );
}

/**
 * Per-phone switch. Your account holds one set of daily totals, and a phone that syncs replaces the days it reads, so only the phone
 * you actually wear should sync. Every other phone leaves this off and still shows the account's data.
 */
function SyncToggle({ on, unsupported, name, onChange }: { on: boolean; unsupported: boolean; name: string; onChange: (on: boolean) => void }) {
  return (
    <Card>
      <View style={styles.toggle}>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Sync this phone</AppText>
          <AppText variant="small" color={Palette.fgMuted}>
            {unsupported
              ? `${name} isn’t available on this phone, so it shows what your other phone synced.`
              : on
                ? `This phone reads ${name} and updates your account. Turn it off on a phone you don’t wear.`
                : "Off: this phone only shows the data already in your account. Turn it on to read this phone and replace those days."}
          </AppText>
        </View>
        {!unsupported && (
          <Switch
            value={on}
            onValueChange={onChange}
            accessibilityLabel="Sync this phone"
          />
        )}
      </View>
    </Card>
  );
}

function SetupCard({ onConnect, name, logo }: { onConnect: () => void; name: string; logo: LogoName | null }) {
  return (
    <Card tone="green">
      <View style={styles.setupHead}>
        {logo ? (
          <AppLogo name={logo} size={40} />
        ) : (
          <View style={styles.badge}>
            <Icon name="heart-pulse" size={20} color={Tints.green.fg} />
          </View>
        )}
        <AppText variant="heading" style={styles.flex}>
          Connect {name}
        </AppText>
      </View>
      <AppText variant="body" color={Palette.fgMuted}>
        Allow Naazhi to read your steps, distance, active energy, heart rate and sleep. They are sent to your account so you
        can see them on the web. When you use the AI chat, your daily totals go to the AI provider so it can answer questions
        about them. You can turn this off any time in your phone’s settings.
      </AppText>
      <Button title="Allow access" icon="shield-heart" onPress={onConnect} />
    </Card>
  );
}

const styles = themedStyles(() => ({
  flex: { flex: 1 },
  head: { gap: Space.xs, marginBottom: Space.lg },
  wide: { maxWidth: WIDE_COLUMN, width: "100%", alignSelf: "center" },
  stack: { gap: Space.md },
  row: { flexDirection: "row", flexWrap: "wrap", gap: Space.lg, alignItems: "flex-start" },
  full: { width: "100%", gap: Space.sm },
  fill: { flex: 1 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: Space.sm },
  tile: { flexGrow: 1, flexBasis: "46%" },
  tileWide: { flexGrow: 1, flexBasis: "31%" },
  badge: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  setupHead: { flexDirection: "row", alignItems: "center", gap: Space.md, marginBottom: Space.sm },
  toggle: { flexDirection: "row", alignItems: "center", gap: Space.md },
  actions: { gap: Space.sm, marginTop: Space.sm },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: Space.sm },
  actionBtn: { flexGrow: 1 },
}));
