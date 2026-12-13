"use client";
import { useEffect, useState } from "react";
import { track } from "../../lib/analytics";
import { useRouter } from "next/navigation";
import { needsCheckout, priceLine } from "@untitled/logic/billing";
import { useBilling, useBillingActions } from "./queries";
import { usePlanPicker } from "./razorpay";

/**
 * A quiet one-line offer at the top of Home for people without a plan. It only promises a free trial when this person can really get one
 * (never used it, the plan has one, and payments are on). Days and price come from Admin → Plans.
 */
export default function TrialBanner() {
  const [err, setErr] = useState("");
  const router = useRouter();
  const b = useBilling().data;
  const picker = usePlanPicker(b, setErr);
  const { choose } = useBillingActions(setErr);
  const plan = b?.plans.find((p) => p.id === "subscription");
  const shown = !!b && !b.plan;
  useEffect(() => {
    if (shown) void track("offer_shown", { where: "home" });
  }, [shown]);
  if (!b || b.plan || !plan) return null;

  const trial = b.trial_available && plan.trial_days > 0 && needsCheckout(b, plan);
  const ownKey = b.plans.some((p) => p.id === "byo");
  const busy = picker.busy || choose.isPending;
  return (
    <section aria-label="Subscription offer" className="mt-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-r3 border border-line bg-surface-muted px-3.5 py-2.5">
      <p className="m-0 min-w-[200px] flex-1 text-[13.5px] text-fg-muted">
        <b className="font-semibold text-fg">{trial ? `${plan.trial_days} days free, join now.` : "Use Naazhi AI."}</b>{" "}
        {trial ? `Then ${priceLine(plan)}. Cancel any time.` : `${priceLine(plan)}. Cancel any time.`}
      </p>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => {
        void track("offer_click", { where: "home", choice: "subscribe" });
        void picker.pick(plan);
      }}>
        {trial ? "Start free trial" : "Subscribe"}
      </button>
      {ownKey && (
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-fg-muted underline disabled:cursor-default"
          disabled={busy}
          onClick={() => {
            void track("offer_click", { where: "home", choice: "own_key" });
            choose.mutate("byo", { onSuccess: () => router.push("/dashboard/settings/billing") });
          }}
        >
          Use my API key
        </button>
      )}
      {err && (
        <p className="form-err m-0 basis-full" role="alert">
          {err}
        </p>
      )}
    </section>
  );
}
