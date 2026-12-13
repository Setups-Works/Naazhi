"use client";
import { useState } from "react";
import { track } from "../../lib/analytics";
import { BrandMark } from "../../components/BrandMark";
import { http, restMessage } from "../../lib/api/rest";
import GetAppDialog, { type PlayMail } from "./GetAppDialog";

/**
 * The card at the foot of the sidebar. "Get" opens the Google Play QR code and emails the same link to the signed-in person, once per
 * browser session (the server also limits how often). Shown only in the open sidebar (web and desktop app).
 */
export default function GetAppCard() {
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState<PlayMail>({ state: "sending" });

  async function get() {
    setOpen(true);
    void track("get_app_open", { where: "sidebar" });
    if (mail.state === "sent") return;
    setMail({ state: "sending" });
    try {
      const { data } = await http.post<{ data: { sentTo: string } }>("/api/v1/account/desktop-link", { platform: "android" });
      setMail({ state: "sent", to: data.sentTo });
      void track("play_link_emailed");
    } catch (e) {
      setMail({ state: "failed", message: restMessage(e, "We couldn’t email the link. Scan the code instead.") });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void get()}
        aria-haspopup="dialog"
        className="mb-2 hidden w-full cursor-pointer items-center gap-2.5 rounded-r3 border border-line bg-surface p-2.5 text-left font-sans hover:bg-hover [.sb[data-drawer=true]_&]:flex [.sb[data-expanded=true]_&]:flex"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-r2 bg-surface-muted" aria-hidden>
          <BrandMark size={20} className="brand-on-light" />
          <BrandMark size={20} tone="light" className="brand-on-dark" />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[13px] font-semibold text-fg">Naazhi is an app</b>
          <span className="block truncate text-[12px] text-fg-muted">Get it on your phone</span>
        </span>
        <span className="shrink-0 rounded-pill bg-fill-dark px-2.5 py-1 text-[12px] font-semibold text-on-dark">Get</span>
      </button>
      {open && <GetAppDialog mail={mail} onClose={() => setOpen(false)} />}
    </>
  );
}
