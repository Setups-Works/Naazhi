import { EMPTY_YOUDO, momentWords, readsLabel, RUN_STATUS_WORDS, YOUDO_EXAMPLES, youDoNext, youDoWhen, type YouDo, type YouDoInput, type YouDoOverview } from "@untitled/logic/youdo";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/Confirm";
import { Icon } from "@/components/ui/Icon";
import { useStartAtTop } from "@/components/ui/Screen";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { hasResult, openResult, useYouDoActions, useYouDoRuns, useYouDos } from "@/features/youdo/queries";
import { YouDoForm } from "@/features/youdo/YouDoForm";
import { Empty, Group, Panel } from "./ui";

type Draft = { id?: string; input: YouDoInput };

function Usage({ usage }: { usage: YouDoOverview["usage"] }) {
  return (
    <View style={styles.usage}>
      {[
        { name: "Running", n: usage.running, max: usage.max_running },
        { name: "Runs this month", n: usage.runs, max: usage.max_runs },
      ].map((u) => (
        <View key={u.name} style={styles.meter} accessible accessibilityLabel={`${u.name}: ${u.n} of ${u.max}`}>
          <AppText variant="small" color={Palette.fgMuted}>
            {u.name}
          </AppText>
          <AppText variant="bodyStrong">{`${u.n} of ${u.max}`}</AppText>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(100, (u.n / u.max) * 100)}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

function History({ y, onClose }: { y: YouDo; onClose: () => void }) {
  const q = useYouDoRuns(y.id);
  return (
    <Sheet visible onClose={onClose} title={y.title}>
      {q.isPending ? <Empty>Loading…</Empty> : null}
      {q.isError ? <Empty>Couldn’t load its history.</Empty> : null}
      {q.data?.length === 0 ? <Empty>It hasn’t run yet.</Empty> : null}
      {q.data?.map((r) => (
        <Pressable
          key={r.id}
          accessibilityRole="button"
          disabled={!hasResult(r)}
          onPress={() => {
            onClose();
            openResult(r);
          }}
          style={styles.run}
        >
          <AppText variant="small" color={Palette.fgSubtle}>{`${momentWords(r.started_at)}${r.status === "done" ? "" : ` · ${RUN_STATUS_WORDS[r.status]}`}`}</AppText>
          <AppText variant="body" numberOfLines={3}>
            {r.summary}
          </AppText>
        </Pressable>
      ))}
    </Sheet>
  );
}

/** YouDo: things Naazhi does on its own, at set times or when an email arrives (same as the web's page). */
export function YouDoPage() {
  const q = useYouDos();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sentence, setSentence] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [history, setHistory] = useState<YouDo | null>(null);
  const { describe, save, toggle, remove, run } = useYouDoActions(setError);
  const { ask, dialog } = useConfirm();
  useStartAtTop(draft ? "form" : "list");
  const items = q.data?.items ?? [];
  const start = (d: Draft) => {
    setError("");
    setNotice("");
    setDraft(d);
  };

  if (draft)
    return (
      <Panel title={draft.id ? "Change this YouDo" : "New YouDo"}>
        <YouDoForm
          key={draft.id ?? draft.input.title}
          initial={draft.input}
          editing={Boolean(draft.id)}
          mail={q.data?.mail ?? false}
          busy={save.isPending}
          error={error}
          onCancel={() => {
            setError("");
            setDraft(null);
          }}
          onSave={(input) => {
            setError("");
            save.mutate(
              { id: draft.id, input },
              {
                onSuccess: (r) => {
                  setDraft(null);
                  setSentence("");
                  setNotice(r && !r.enabled ? "Saved, but paused: three are running already. Pause one to start it." : "");
                },
              },
            );
          }}
        />
      </Panel>
    );

  return (
    <>
      {dialog}
      {history ? <History y={history} onClose={() => setHistory(null)} /> : null}
      {q.data ? <Usage usage={q.data.usage} /> : null}
      {error ? <Banner kind="error">{error}</Banner> : null}
      {notice ? <Banner>{notice}</Banner> : null}
      <Panel title="Describe a YouDo">
        <TextField label="What should Naazhi do, and when?" value={sentence} onChangeText={setSentence} multiline minHeight={80} maxLength={1000} placeholder="Every Friday at 5pm, tell me what slipped this week" />
        <Button
          title="Continue"
          loading={describe.isPending}
          disabled={sentence.trim().length < 3}
          onPress={() => {
            setError("");
            describe.mutate(sentence.trim(), { onSuccess: (input) => start({ input }) });
          }}
        />
        <Button title="Set up by hand" kind="secondary" icon="plus" onPress={() => start({ input: EMPTY_YOUDO })} />
        <AppText variant="small" color={Palette.fgSubtle}>
          You’ll check the details before anything is set up.
        </AppText>
      </Panel>

      <Group title="Your YouDos">
        {q.isPending ? <Empty>Loading…</Empty> : null}
        {q.isError ? (
          <View style={styles.item}>
            <AppText variant="small">Couldn’t load your YouDos.</AppText>
            <Button title="Try again" kind="secondary" onPress={() => void q.refetch()} />
          </View>
        ) : null}
        {q.data && !items.length ? <Empty>Nothing set up yet. Describe one above, or start from an example.</Empty> : null}
        {items.map((y, i) => {
          const last = y.last_run;
          return (
            <View key={y.id} style={[styles.item, i < items.length - 1 ? styles.line : null]}>
              <View style={styles.head}>
                <View style={styles.headText}>
                  <AppText variant="bodyStrong">{y.title}</AppText>
                  <AppText variant="small" color={Palette.fgMuted}>{`${youDoWhen(y)} · ${youDoNext(y)}`}</AppText>
                  {y.reads.length ? <AppText variant="small" color={Palette.fgSubtle}>{`Reads: ${readsLabel(y.reads)}`}</AppText> : null}
                </View>
                <Switch
                  accessibilityLabel={`${y.title}: on`}
                  value={y.enabled}
                  onValueChange={(on) => {
                    setError("");
                    toggle.mutate({ id: y.id, on });
                  }}
                />
              </View>
              {y.problem ? (
                <Banner kind="error">{y.problem}</Banner>
              ) : last ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Open the last result of ${y.title}`} disabled={!hasResult(last)} onPress={() => openResult(last)} style={styles.last}>
                  <AppText variant="small" color={Palette.fgMuted} numberOfLines={3}>{`${last.status === "done" ? "" : `${RUN_STATUS_WORDS[last.status]}. `}${last.summary}`}</AppText>
                </Pressable>
              ) : null}
              <View style={styles.actions}>
                {[
                  {
                    label: run.isPending && run.variables === y.id ? "Running…" : "Run now",
                    act: () => {
                      if (run.isPending) return;
                      setError("");
                      run.mutate(y.id);
                    },
                  },
                  { label: "Change", act: () => start({ id: y.id, input: { title: y.title, instruction: y.instruction, trigger: y.trigger, repeat: y.repeat, weekday: y.weekday, month_day: y.month_day, time: y.time, mail_match: y.mail_match, reads: y.reads, deliver: y.deliver } }) },
                  { label: "History", act: () => setHistory(y) },
                  {
                    label: "Delete",
                    act: () => void ask({ title: "Delete this YouDo?", body: `“${y.title}” stops for good. What it already wrote stays in your chats and notes.`, confirmLabel: "Delete", danger: true }).then((yes) => (yes ? remove.mutate(y.id) : undefined)),
                  },
                ].map((b) => (
                  <Pressable key={b.label} accessibilityRole="button" accessibilityLabel={`${b.label}: ${y.title}`} onPress={b.act} style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}>
                    <AppText variant="small" color={b.label === "Delete" ? Palette.clayFg : Palette.fg}>
                      {b.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
      </Group>

      <Group title="Start from an example">
        {YOUDO_EXAMPLES.map((x, i) => (
          <Pressable key={x.draft.title} accessibilityRole="button" onPress={() => start({ input: x.draft })} style={({ pressed }) => [styles.example, i < YOUDO_EXAMPLES.length - 1 ? styles.line : null, pressed ? styles.pressed : null]}>
            <Icon name={x.draft.trigger === "email" ? "envelope" : "clock"} size={16} color={Palette.fgMuted} />
            <View style={styles.headText}>
              <AppText variant="bodyStrong">{x.draft.title}</AppText>
              <AppText variant="small" color={Palette.fgMuted}>
                {x.body}
              </AppText>
              <AppText variant="small" color={Palette.fgSubtle}>
                {x.draft.trigger === "email" ? "When an email arrives" : youDoWhen(x.draft)}
              </AppText>
            </View>
          </Pressable>
        ))}
      </Group>
    </>
  );
}

const styles = themedStyles(() => ({
  usage: { flexDirection: "row", gap: Space.sm },
  meter: { flex: 1, gap: 4, padding: 14, borderWidth: 1, borderColor: Palette.line, borderRadius: Radius.r3, backgroundColor: Palette.surface },
  track: { height: 4, marginTop: 4, borderRadius: Radius.pill, overflow: "hidden", backgroundColor: Palette.surfaceMuted },
  fill: { height: 4, borderRadius: Radius.pill, backgroundColor: Palette.fillDark },
  item: { gap: 10, padding: 14 },
  line: { borderBottomWidth: 1, borderBottomColor: Palette.line },
  head: { flexDirection: "row", alignItems: "flex-start", gap: Space.md },
  headText: { flex: 1, gap: 2 },
  last: { padding: 10, borderRadius: Radius.r2, backgroundColor: Palette.surfaceMuted },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Space.sm },
  action: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderColor: Palette.line, borderRadius: Radius.pill },
  pressed: { backgroundColor: Palette.surfaceMuted },
  example: { flexDirection: "row", alignItems: "flex-start", gap: Space.md, padding: 14 },
  run: { gap: 2, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Palette.line },
}));
