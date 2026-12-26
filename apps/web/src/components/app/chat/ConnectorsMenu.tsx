"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { faCheck, faPlug, faPlus } from "@fortawesome/free-solid-svg-icons";
import { Icon as FA } from "@/components/ui/Icon";
import { useComposioStatus, useConnectComposio } from "../../../features/integrations/composio";
import { useConnectZoho, useZohoStatus } from "../../../features/integrations/zoho";
import { COMPOSIO_APP_IDS } from "../../../lib/composio/apps";
import { googleConnectors, zohoConnectors, type Connector } from "../../../lib/connectors";
import { ZOHO_SERVICES, type ZohoServiceId } from "../../../lib/zoho";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";

const GOOGLE = googleConnectors(COMPOSIO_APP_IDS);
const ZOHO = zohoConnectors(Object.keys(ZOHO_SERVICES) as ZohoServiceId[]);
/** What a first Zoho sign-in asks for: the services tried on live accounts. Settings has the full choice. */
const ZOHO_START = (Object.keys(ZOHO_SERVICES) as ZohoServiceId[]).filter((id) => !ZOHO_SERVICES[id].beta);

const Logo = ({ src, size = 18 }: { src: string; size?: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt="" width={size} height={size} className="shrink-0 object-contain" />
);

/** Comes back from a sign-in that started here ("?composio=…" or "?zoho=…"): how it went, and the address without it. */
function takeReturn(): "connected" | "error" | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const result = url.searchParams.get("composio") ?? url.searchParams.get("zoho");
  return result === null ? null : result === "connected" ? "connected" : "error";
}

/** Under its own heading "Zoho Mail" is just "Mail". */
const shortName = (label: string) => label.replace(/^(Zoho|Google) /, "");

type ServiceProps = {
  name: string;
  logo: string;
  note: string;
  /** Everything it offers; the connected ones can be ticked, the others added. */
  tools: Connector[];
  connected: Connector[];
  /** False when this server has no key for it: the list still shows what there is. */
  offered: boolean;
  busy: boolean;
  onConnect: () => void;
  onAdd: (c: Connector) => void;
  picked: string[];
  onToggle: (label: string) => void;
};

function Service({ name, logo, note, tools, connected, offered, busy, onConnect, onAdd, picked, onToggle }: ServiceProps) {
  return (
    <section aria-label={name} className="border-b pb-1.5 last:border-0">
      <header className="flex items-center gap-3 px-2.5 py-2">
        <Logo src={logo} size={20} />
        <span className="min-w-0 flex-1">
          <b className="block text-[14.5px] font-medium">{name}</b>
          <small className="block text-[13px] text-ink-3">{!offered ? "Not set up on this server yet" : connected.length ? "Tick an app to use it in this message" : note}</small>
        </span>
        {offered && !connected.length && (
          <button type="button" className="btn btn-secondary btn-sm h-8 px-3 text-[13px]" disabled={busy} onClick={onConnect}>
            {busy ? "Opening…" : "Connect"}
          </button>
        )}
      </header>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 px-2.5 pt-0.5 pb-2" aria-label={`${name} apps`}>
        {tools.map((c) => {
          const on = connected.some((x) => x.id === c.id);
          const chosen = on && picked.includes(c.label);
          return (
            <li key={c.id}>
              <button
                type="button"
                {...(on ? { role: "checkbox", "aria-checked": chosen, "aria-label": c.label } : { "aria-label": offered ? `Add ${c.label}` : `${c.label}, not set up on this server yet` })}
                disabled={!on && (!offered || busy)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-pill border px-2.5 text-[13px] hover:bg-hover aria-checked:border-ink aria-checked:bg-hover disabled:cursor-default disabled:text-ink-3 disabled:hover:bg-transparent max-[560px]:h-9"
                onClick={() => (on ? onToggle(c.label) : onAdd(c))}
              >
                <Logo src={c.logo} size={14} />
                {shortName(c.label)}
                {chosen ? <FA icon={faCheck} className="text-[10px]" /> : !on && offered ? <FA icon={faPlus} className="text-[10px] text-ink-3" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The apps chat can use: every Google and Zoho tool is listed; tick a connected one to use it in this message, or add another without leaving the chat for long. */
export default function ConnectorsMenu({ picked, onToggle }: { picked: string[]; onToggle: (label: string) => void }) {
  const google = useComposioStatus();
  const zoho = useZohoStatus();
  const connectGoogle = useConnectComposio();
  const connectZoho = useConnectZoho();
  const [back] = useState(takeReturn);
  const [open, setOpen] = useState(back !== null);
  useEffect(() => {
    if (!back) return;
    const url = new URL(window.location.href);
    for (const k of ["composio", "zoho", "msg"]) url.searchParams.delete(k);
    window.history.replaceState(window.history.state, "", url);
  }, [back]);

  const apps = (google.data?.apps ?? []).filter((a) => a.state === "connected").map((a) => a.app);
  const zohoOn = zoho.data?.connected === true;
  const services = zohoOn ? zoho.data!.services : [];
  // Another page than the chat (the floating window) returns to Settings, as the sign-in always did.
  const returnTo = () => {
    const c = new URLSearchParams(window.location.search).get("c");
    return `/dashboard/chat${c ? `?c=${c}` : ""}`;
  };
  const addGoogle = () => connectGoogle.mutate({ returnTo: returnTo() });
  // Zoho's page grants a whole set at a time, so the ones already connected are asked for again with the new one.
  const addZoho = (ids: string[]) => connectZoho.mutate({ services: [...new Set([...services, ...ids])], returnTo: returnTo() });
  const failed = connectGoogle.error ?? connectZoho.error;
  const waiting = google.isPending || zoho.isPending;
  const unread = google.isError || zoho.isError;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Connected apps${picked.length ? `: ${picked.join(", ")} in this message` : ""}`} title="Connected apps" className="ne-btn">
          <FA icon={faPlug} />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" collisionPadding={12} className="max-h-[min(460px,var(--radix-popover-content-available-height))] w-[min(330px,calc(100vw-24px))] overflow-y-auto p-2">
        {(back === "error" || failed) && (
          <p className="m-0 px-2.5 py-2 text-[13.5px] text-critical" role="alert">
            {failed ? failed.message : "That app wasn’t connected. Try again."}
          </p>
        )}
        {waiting && <p className="m-0 px-2.5 py-2 text-[14px] text-ink-2">Loading your apps…</p>}
        {unread && <p className="m-0 px-2.5 py-2 text-[14px] text-ink-2">Your apps could not be loaded. Close this and try again.</p>}
        {google.data && (
          <Service name="Google Workspace" logo="/logos/google.svg" note="One sign-in adds all three" tools={GOOGLE} connected={GOOGLE.filter((c) => apps.some((a) => c.id === `google-${a}`))} offered={google.data.configured} busy={connectGoogle.isPending} onConnect={addGoogle} onAdd={addGoogle} picked={picked} onToggle={onToggle} />
        )}
        {zoho.data && (
          <Service name="Zoho" logo="/logos/zoho.svg" note="Connect the usual ones, or add just what you use" tools={ZOHO} connected={zohoConnectors(services)} offered={zoho.data.configured} busy={connectZoho.isPending} onConnect={() => addZoho(ZOHO_START)} onAdd={(c) => addZoho([c.id.replace("zoho-", "")])} picked={picked} onToggle={onToggle} />
        )}
        <Link href={apps.length || !zohoOn ? "/dashboard/settings/google" : "/dashboard/settings/zoho"} className="mt-1 block rounded-r2 px-2.5 py-2 text-[13.5px] text-ink-2 hover:bg-hover">
          Manage apps in Settings
        </Link>
      </PopoverContent>
    </Popover>
  );
}
