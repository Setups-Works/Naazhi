import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createBillingApi } from "@untitled/api-client";
import { formatMoney, needsCheckout } from "@untitled/logic";
import type { BillingPlan, MyBilling } from "@untitled/types";

import { api, errorMessage } from "@/lib/api";
import { mobileEnv } from "@/config/env";
import { paletteFor } from "@/constants/theme";
import { qk } from "@/lib/queryKeys";
import { useBillingActions } from "./queries";
import { track } from "@/features/analytics";

/**
 * Pays for a plan with Razorpay's native checkout (autopay: UPI AutoPay, card, e-mandate in India; card in US dollars everywhere else). The server creates the subscription and
 * verifies the result exactly as for the web; this only opens the sheet and hands what it returns back. The native module is not in
 * Expo Go, so it is loaded when first needed and a missing module becomes a friendly message instead of a crash.
 */
const billingApi = createBillingApi(api);

/** Naazhi's name, logo and green inside Razorpay's payment sheet (always the light-scheme brand colour, whatever the phone shows). */
const brand = () => ({
  name: "Naazhi",
  theme: { color: paletteFor(false).brand },
  ...(mobileEnv.apiBaseUrl ? { image: `${mobileEnv.apiBaseUrl}/brand/icon-512.png` } : {}),
});

type Failure = { code?: number; description?: string };

/** `pick(plan)` for every "Choose this plan" button: opens Razorpay for a paid plan, otherwise switches at once. */
export function usePlanPicker(billing: MyBilling | undefined, onError: (message: string) => void) {
  const qc = useQueryClient();
  const { choose } = useBillingActions(onError);
  const [paying, setPaying] = useState<string | null>(null);

  async function pick(plan: BillingPlan) {
    if (!billing || !needsCheckout(billing, plan)) return choose.mutate(plan.id);
    onError("");
    setPaying(plan.id);
    try {
      const s = await billingApi.checkout(plan.id);
      track("checkout_open", { plan: plan.id });
      let sdk: typeof import("react-native-razorpay").default;
      try {
        sdk = (await import("react-native-razorpay")).default;
      } catch {
        throw new Error("Payments need the installed Naazhi app. Update the app, or subscribe on the website.");
      }
      const r = await sdk
        .open({ key: s.key_id, subscription_id: s.subscription_id, ...brand(), description: s.trial_days > 0 ? `${s.name}: ${s.trial_days} days free, then ${formatMoney(s.amount, s.currency)} / month` : `${s.name}, ${formatMoney(s.amount, s.currency)}`, prefill: s.prefill })
        .catch((e: Failure) => {
          // code 0 on Android and 2 on iOS mean the person closed the sheet; that is not an error.
          if (e?.code === 0 || e?.code === 2) return null;
          throw new Error("That payment didn’t go through. You haven’t been charged. Try again or use another method.");
        });
      if (!r) return track("checkout_closed", { plan: plan.id });
      const data = await billingApi
        .confirm({ paymentId: r.razorpay_payment_id, subscriptionId: r.razorpay_subscription_id ?? s.subscription_id, signature: r.razorpay_signature })
        .catch(() => {
          throw new Error("Your payment went through but we couldn’t confirm it yet. It will appear shortly; contact us if it doesn’t.");
        });
      qc.setQueryData(qk.billing, data);
      track("checkout_done", { plan: plan.id });
    } catch (e) {
      onError(e instanceof Error && e.message ? e.message : errorMessage(e));
    } finally {
      setPaying(null);
    }
  }
  return { pick, busy: paying !== null || choose.isPending, loadingId: paying ?? (choose.isPending ? (choose.variables ?? null) : null) };
}

/** `topUp(amountCents)`: adds Pay as you go credit with a one-time Razorpay payment (the server creates the order and verifies the result). */
export function useTopUp(onError: (message: string) => void) {
  const qc = useQueryClient();
  const [paying, setPaying] = useState(false);

  async function topUp(amountCents: number) {
    onError("");
    setPaying(true);
    try {
      const s = await billingApi.topup(amountCents);
      let sdk: typeof import("react-native-razorpay").default;
      try {
        sdk = (await import("react-native-razorpay")).default;
      } catch {
        throw new Error("Payments need the installed Naazhi app. Update the app, or add credit on the website.");
      }
      const r = await sdk
        .open({ key: s.key_id, order_id: s.order_id, amount: s.amount, currency: s.currency, ...brand(), description: s.description, prefill: s.prefill })
        .catch((e: Failure) => {
          if (e?.code === 0 || e?.code === 2) return null;
          throw new Error("That payment didn’t go through. You haven’t been charged. Try again or use another method.");
        });
      if (!r) return;
      const data = await billingApi
        .confirmTopup({ paymentId: r.razorpay_payment_id, orderId: r.razorpay_order_id ?? s.order_id, signature: r.razorpay_signature })
        .catch(() => {
          throw new Error("Your payment went through but we couldn’t add the credit yet. It will appear shortly; contact us if it doesn’t.");
        });
      qc.setQueryData(qk.billing, data);
    } catch (e) {
      onError(e instanceof Error && e.message ? e.message : errorMessage(e));
    } finally {
      setPaying(false);
    }
  }
  return { topUp, busy: paying };
}
