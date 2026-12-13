import { needsCheckout, priceLine } from "@untitled/logic";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { track } from "@/features/analytics";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Font, Palette, Radius, themedStyles } from "@/constants/theme";
import { usePlanPicker } from "./checkout";
import { useBilling, useBillingActions } from "./queries";

/**
 * A quiet offer on Home for people without a plan (the web twin is features/billing/TrialBanner). It only promises a free trial when
 * this person can really get one. Days and price come from Admin → Plans.
 */
export function TrialBanner() {
  const [err, setErr] = useState("");
  const b = useBilling().data;
  const picker = usePlanPicker(b, setErr);
  const { choose } = useBillingActions(setErr);
  const plan = b?.plans.find((p) => p.id === "subscription");
  const shown = !!b && !b.plan;
  useEffect(() => {
    if (shown) track("offer_shown", { where: "home" });
  }, [shown]);
  if (!b || b.plan || !plan) return null;

  const trial = b.trial_available && plan.trial_days > 0 && needsCheckout(b, plan);
  const ownKey = b.plans.some((p) => p.id === "byo");
  const busy = picker.busy || choose.isPending;

  return (
    <View style={styles.banner}>
      <AppText variant="small" color={Palette.fgMuted}>
        <AppText variant="small" color={Palette.fg} style={styles.strong}>{trial ? `${plan.trial_days} days free, join now.` : "Use Naazhi AI."}</AppText>{" "}
        {`${trial ? "Then " : ""}${priceLine(plan)}. Cancel any time.`}
      </AppText>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
            track("offer_click", { where: "home", choice: "subscribe" });
            void picker.pick(plan);
          }} style={[styles.button, busy ? styles.busy : null]}>
          <AppText variant="small" color={Palette.onDark} style={styles.strong}>{trial ? "Start free trial" : "Subscribe"}</AppText>
        </Pressable>
        {ownKey ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            hitSlop={8}
            onPress={() => {
              track("offer_click", { where: "home", choice: "own_key" });
              choose.mutate("byo", { onSuccess: () => router.push({ pathname: "/profile", params: { section: "billing" } }) });
            }}
          >
            <AppText variant="small" color={Palette.fgMuted} style={styles.link}>Use my API key</AppText>
          </Pressable>
        ) : null}
      </View>
      {err ? <AppText variant="small" color={Palette.clayFg} accessibilityRole="alert">{err}</AppText> : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  banner: { gap: 8, padding: 12, borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surfaceMuted },
  strong: { ...Font.sansMedium },
  actions: { flexDirection: "row", alignItems: "center", gap: 16 },
  button: { minHeight: 36, justifyContent: "center", borderRadius: Radius.pill, paddingHorizontal: 16, backgroundColor: Palette.fillDark },
  link: { textDecorationLine: "underline" },
  busy: { opacity: 0.6 },
}));
