"use client";
import { useEffect, useState } from "react";
import { track } from "../../lib/analytics";
import { useRouter } from "next/navigation";
import { priceLine, trialButtonLabel, trialLine, needsCheckout } from "@untitled/logic/billing";
import type { BillingPlan } from "@untitled/types";
import { useBilling, useBillingActions } from "./queries";
import { usePlanPicker } from "./razorpay";

/** The two ways into AI offered in the chat. Pay as you go stays on the billing screen. */
const OFFERED = ["subscription", "byo"] as const;

/**
 * Shown in the chat when the AI refuses a message because the person has no plan. Names, prices and taglines come from the plans
 * (Admin → Plans). Disappears by itself once a plan is chosen.
 */
export default function AiPlanPrompt() {
  const [err, setErr] = useState("");
  const router = useRouter();
  const b = useBilling().data;
  const picker = usePlanPicker(b, setErr);
  const { choose } = useBillingActions(setErr);
  const shown = !!b && !b.plan;
  useEffect(() => {
    if (shown) void track("offer_shown", { where: "chat" });
  }, [shown]);
  if (!b || b.plan) return null;

  const plans = OFFERED.map((id) => b.plans.find((p) => p.id === id)).filter((p): p is BillingPlan => !!p);
  const openBilling = () => router.push("/dashboard/settings/billing");
  const busy = picker.busy || choose.isPending;

  return (
    <section aria-label="Choose a plan to use AI" className="mb-2 flex flex-col gap-2.5 rounded-r3 border border-line bg-surface p-3.5 font-sans text-fg">
      <div>
        <h3 className="m-0 text-[14.5px] font-semibold">Choose a plan to use AI</h3>
        <p className="m-0 text-[13px] text-fg-muted">Your message is saved. Pick a plan, then send it again.</p>
      </div>
      {err && (
        <p className="form-err" role="alert">
          {err}
        </p>
      )}
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        {plans.map((p) => {
          const own = p.id === "byo";
          const trial = !own && b.trial_available && p.trial_days > 0 && needsCheckout(b, p);
          return (
            <div key={p.id} className="flex flex-col gap-1.5 rounded-r2 bg-surface-muted p-3">
              <b className="text-[13.5px]">{p.name}</b>
              <span className="text-[13px] text-fg-muted">{trial ? trialLine(p) : priceLine(p)}</span>
              <span className="text-[12.5px] text-fg-subtle">{p.tagline}</span>
              <button
                type="button"
                className={`btn btn-sm mt-auto ${own ? "btn-secondary" : "btn-primary"}`}
                disabled={busy}
                onClick={() => {
                  void track("offer_click", { where: "chat", choice: own ? "own_key" : "subscribe" });
                  if (own) choose.mutate(p.id, { onSuccess: openBilling });
                  else void picker.pick(p);
                }}
              >
                {own ? "Use my API key" : ((trial ? trialButtonLabel(p, true) : null) ?? "Subscribe")}
              </button>
            </div>
          );
        })}
      </div>
      <button type="button" className="cursor-pointer self-start text-[12.5px] text-fg-muted underline" onClick={openBilling}>
        See all plans
      </button>
    </section>
  );
}
