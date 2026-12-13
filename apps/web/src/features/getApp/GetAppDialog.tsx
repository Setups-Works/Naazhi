"use client";
import Image from "next/image";
import Modal from "../../components/ui/Modal";
import { siteHref } from "../../lib/hosts";
import { GOOGLE_PLAY_URL } from "../../lib/site";

export type PlayMail = { state: "sending" } | { state: "sent"; to: string } | { state: "failed"; message: string };

/** "Get" on the sidebar card: a QR code for the Google Play listing, the link itself, and where the emailed copy went. */
export default function GetAppDialog({ mail, onClose }: { mail: PlayMail; onClose: () => void }) {
  return (
    <Modal label="Get Naazhi on your phone" onClose={onClose} size="sm">
      <div className="flex flex-col items-center gap-3 p-6 text-center font-sans text-fg">
        <h2 className="m-0 text-[18px] font-semibold">Get Naazhi on your phone</h2>
        <p className="m-0 text-[13.5px] text-fg-muted">Scan with your Android phone to open it on Google Play.</p>
        <Image src="/brand/google-play-qr.svg" alt="QR code for Naazhi on Google Play" width={200} height={200} unoptimized className="size-[200px] rounded-r3" />
        <a className="btn btn-primary btn-sm" href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer">
          Open in Google Play
        </a>
        <p className="m-0 min-h-5 text-[13px] text-fg-muted" role="status">
          {mail.state === "sending" ? "Emailing you the link…" : mail.state === "sent" ? `We also emailed the link to ${mail.to}.` : mail.message}
        </p>
        <div className="flex gap-4 text-[13px]">
          <a className="text-fg-muted underline" href={siteHref("/download")} target="_blank" rel="noopener">
            Mac and Windows
          </a>
          <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-fg-muted underline" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
