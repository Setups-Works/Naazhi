import { needsCheckout, priceLine, trialButtonLabel, trialLine } from "@untitled/logic";
import type { BillingPlan } from "@untitled/types";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { track } from "@/features/analytics";
import { View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Palette, Radius, themedStyles } from "@/constants/theme";
import { usePlanPicker } from "./checkout";
import { useBilling, useBillingActions } from "./queries";

/** The two ways into AI offered in the chat. Pay as you go stays on the pricing screen. */
const OFFERED = ["subscription", "byo"] as const;

/**
 * Shown in the chat when the AI refuses a message because the person has no plan (the web twin is features/billing/AiPlanPrompt).
 * Names and prices come from the plans (Admin → Plans). Disappears by itself once a plan is chosen.
 */
export function AiPlanPrompt() {
  const [err, setErr] = useState("");
  const b = useBilling().data;
  const picker = usePlanPicker(b, setErr);
  const { choose } = useBillingActions(setErr);
  const shown = !!b && !b.plan;
  useEffect(() => {
    if (shown) track("offer_shown", { where: "chat" });
  }, [shown]);
  if (!b || b.plan) return null;

  const plans = OFFERED.map((id) => b.plans.find((p) => p.id === id)).filter((p): p is BillingPlan => !!p);
  const busy = picker.busy || choose.isPending;

  return (
    <View style={styles.card}>
      <View>
        <AppText variant="bodyStrong" accessibilityRole="header">Choose a plan to use AI</AppText>
        <AppText variant="small" color={Palette.fgMuted}>Your message is saved. Pick a plan, then send it again.</AppText>
      </View>
      {err ? <Banner kind="error">{err}</Banner> : null}
      {plans.map((p) => {
        const own = p.id === "byo";
        const trial = !own && b.trial_available && p.trial_days > 0 && needsCheckout(b, p);
        return (
          <View key={p.id} style={styles.plan}>
            <AppText variant="small" color={Palette.fgMuted}>{p.name} · {trial ? trialLine(p) : priceLine(p)}</AppText>
            <Button
              title={own ? "Use my API key" : ((trial ? trialButtonLabel(p, true) : null) ?? "Subscribe")}
              kind={own ? "secondary" : "primary"}
              disabled={busy}
              loading={own ? choose.isPending : picker.loadingId === p.id}
              onPress={() => {
                track("offer_click", { where: "chat", choice: own ? "own_key" : "subscribe" });
                if (own) choose.mutate(p.id, { onSuccess: () => router.push({ pathname: "/profile", params: { section: "billing" } }) });
                else void picker.pick(p);
              }}
            />
          </View>
        );
      })}
      <Button title="See all plans" kind="ghost" onPress={() => router.push("/pricing")} />
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { gap: 10, marginHorizontal: 12, marginBottom: 8, padding: 14, borderRadius: Radius.r3, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.glassHi },
  plan: { gap: 4 },
}));
