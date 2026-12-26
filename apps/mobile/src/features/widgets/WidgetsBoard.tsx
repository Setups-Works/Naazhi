import { CUSTOM_WIDGET_LIMITS, drawWidget, EMPTY_WIDGET, WIDGET_EXAMPLES, widgetSays, type CustomWidgetInput, type WidgetFeed } from "@untitled/logic/customWidgets";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { placeOnHomeScreen } from "./place";
import { useNow, useWidgetActions, useWidgets, WIDGET_WORDS } from "./queries";
import { WidgetCard } from "./WidgetCard";
import { WidgetForm } from "./WidgetForm";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/Confirm";
import { Icon } from "@/components/ui/Icon";
import { Screen } from "@/components/ui/Screen";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { TextField } from "@/components/ui/TextField";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { askChat } from "@/features/chat/handoff";
import { useAiProviders } from "@/features/chat/providers";

type Draft = { id?: string; input: CustomWidgetInput };

/** What was saved, without the items the server read for it. */
const inputOf = (w: WidgetFeed): CustomWidgetInput => ({ title: w.title, tint: w.tint, details: w.details, blocks: w.blocks.map(({ rows: _r, problem: _p, ...b }) => b) });
/** The first message of the chat that makes the widget. "Widget" is in it, which is what tells the assistant what is wanted. */
const askFor = (s: string) => (/\bwidgets?\b/i.test(s) ? s : `Make me a widget: ${s}`);

const IOS_STEPS = ["Hold an empty spot on the home screen, then tap Edit and Add Widget.", "Find Naazhi, choose My widget and a size, then add it.", "Hold the new widget, tap Edit Widget, and pick this one."];

/** Workspace on the phone: a person's own widgets, live, and the way onto the home screen (same as the web's page). */
export function WidgetsBoard() {
  const q = useWidgets();
  const [error, setError] = useState("");
  const [sentence, setSentence] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [menu, setMenu] = useState<WidgetFeed | null>(null);
  const [placing, setPlacing] = useState<WidgetFeed | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const { describe, save, remove, tick } = useWidgetActions(setError);
  const { provider, loading } = useAiProviders();
  const { ask, dialog } = useConfirm();
  const now = useNow();
  const full = (q.data?.length ?? 0) >= CUSTOM_WIDGET_LIMITS.total;
  const start = (d: Draft) => {
    setError("");
    setDraft(d);
  };

  function make() {
    const said = sentence.trim();
    setError("");
    // Made in chat, where it can be talked over. Without an AI the sentence is read by its plain words, into the form.
    if (provider !== "none" || loading) {
      setSentence("");
      return askChat(askFor(said));
    }
    describe.mutate(said, { onSuccess: (input) => start({ input }) });
  }

  async function place(w: WidgetFeed) {
    setMenu(null);
    // Android asks the launcher itself; on an iPhone only the person can add a widget, so the steps are shown.
    if (Platform.OS === "android" && (await placeOnHomeScreen(w.id))) return;
    setPlacing(w);
  }

  if (draft)
    return (
      <Screen edges={[]} page="form">
        <AppText variant="title">{draft.id ? "Change this widget" : "New widget"}</AppText>
        <WidgetForm
          key={draft.id ?? draft.input.title}
          initial={draft.input}
          editing={Boolean(draft.id)}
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
                onSuccess: () => {
                  setDraft(null);
                  setSentence("");
                },
              },
            );
          }}
        />
      </Screen>
    );

  return (
    <Screen edges={[]} page="list" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isPending}>
      {dialog}
      <View style={styles.head}>
        <AppText variant="title">Your widgets</AppText>
        <AppText variant="body" color={Palette.fgMuted}>
          Say what you want to keep an eye on. Your widgets show here, and on your home screen.
        </AppText>
      </View>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <TextField label="What should it show?" value={sentence} onChangeText={setSentence} multiline minHeight={64} maxLength={CUSTOM_WIDGET_LIMITS.describe - 20} placeholder="My next 2 meetings and what’s due today" />
      <Button title="Create in chat" loading={describe.isPending} disabled={full || sentence.trim().length < 3} onPress={make} />
      <Button title="Build it yourself" kind="secondary" icon="plus" disabled={full} onPress={() => start({ input: EMPTY_WIDGET })} />
      {full ? <AppText variant="small">{`You have ${CUSTOM_WIDGET_LIMITS.total} widgets, the most you can keep. Delete one to add another.`}</AppText> : null}

      {q.isPending ? <LoadingState /> : null}
      {q.isError ? <ErrorState message="Couldn’t load your widgets." onRetry={() => void q.refetch()} /> : null}
      {q.data?.map((w) => (
        <WidgetCard
          key={w.id}
          face={drawWidget(w, now, WIDGET_WORDS)}
          ticked={ticked}
          onTick={(id, done) => {
            setError("");
            setTicked((t) => (done ? [...t, id] : t.filter((x) => x !== id)));
            tick.mutate({ id, done }, { onError: () => setTicked((t) => (done ? t.filter((x) => x !== id) : [...t, id])) });
          }}
          menu={
            <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${w.title}`} hitSlop={12} onPress={() => setMenu(w)}>
              <Icon name="ellipsis" size={18} color={Palette.fgMuted} />
            </Pressable>
          }
        />
      ))}

      {!full ? (
        <View style={styles.examples}>
          <AppText variant="label">Start from an example</AppText>
          {WIDGET_EXAMPLES.map((x) => (
            <Pressable key={x.draft.title} accessibilityRole="button" onPress={() => start({ input: x.draft })} style={({ pressed }) => [styles.example, pressed ? styles.pressed : null]}>
              <AppText variant="bodyStrong">{x.draft.title}</AppText>
              <AppText variant="small" color={Palette.fgMuted}>
                {x.body}
              </AppText>
              <AppText variant="small" color={Palette.fgSubtle}>
                {widgetSays(x.draft)}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {menu ? (
        <Sheet visible onClose={() => setMenu(null)} title={menu.title}>
          <Button title="Add to home screen" icon="mobile-screen" onPress={() => void place(menu)} />
          <Button
            title="Change"
            kind="secondary"
            onPress={() => {
              start({ id: menu.id, input: inputOf(menu) });
              setMenu(null);
            }}
          />
          <Button
            title="Delete"
            kind="danger"
            onPress={async () => {
              const w = menu;
              setMenu(null);
              if (await ask({ title: "Delete this widget?", body: `“${w.title}” also leaves your home screen. What it shows stays where it is.`, confirmLabel: "Delete", danger: true })) remove.mutate(w.id);
            }}
          />
        </Sheet>
      ) : null}
      {placing ? (
        <Sheet visible onClose={() => setPlacing(null)} title={`Put “${placing.title}” on your home screen`}>
          {(Platform.OS === "ios" ? IOS_STEPS : ["Hold an empty spot on the home screen and open Widgets.", "Find Naazhi and drag My widget to your screen.", "Pick this one from the list that opens."]).map((s, i) => (
            <AppText key={s} variant="body">{`${i + 1}. ${s}`}</AppText>
          ))}
          <Button title="Got it" onPress={() => setPlacing(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  head: { gap: 6 },
  examples: { gap: Space.sm, marginTop: Space.sm },
  example: { gap: 3, borderWidth: 1, borderColor: Palette.line, borderRadius: Radius.r3, backgroundColor: Palette.surface, padding: 14 },
  pressed: { backgroundColor: Palette.surfaceMuted },
}));
