import { NOTIFICATION_KINDS } from "@untitled/logic";
import { faBullhorn } from "@fortawesome/free-solid-svg-icons";
import { Icon as FA } from "@/components/ui/Icon";

/** How a message will look where it arrives, updated as it is typed: the phone's notification and the inbox row in the app. */
export default function MessagePreview({ title, body, push }: { title: string; body: string; push: boolean }) {
  const t = title.trim() || "Your title";
  const b = body.trim() || "Your message shows here as you type it.";
  const faint = !title.trim() && !body.trim();

  return (
    <section aria-label="Preview" className="rounded-r3 bg-sunken p-4">
      <div className="mb-3 text-[12.5px] font-semibold text-fg-muted">Preview</div>
      <div className={`grid gap-4 md:grid-cols-2 ${faint ? "opacity-60" : ""}`}>
        <figure className="m-0 min-w-0">
          <div className="flex gap-3 rounded-r4 bg-raised p-3.5 shadow-e2">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static brand icon */}
            <img src="/brand/icon-192.png" alt="" width={36} height={36} className="size-9 shrink-0 rounded-r2" />
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] text-fg-subtle">Naazhi · now</div>
              <div className="truncate text-[14px] font-semibold text-fg">{t}</div>
              <div className="line-clamp-2 text-[13px] break-words text-fg-muted">{b}</div>
            </div>
          </div>
          <figcaption className="mt-2 text-[12px] text-fg-subtle">{push ? "On the phone (Android). Long text is cut until it is opened." : "Push isn’t set up, so phones show nothing."}</figcaption>
        </figure>
        <figure className="m-0 min-w-0">
          <div className="rounded-r3 bg-raised p-3.5 shadow-[inset_0_0_0_1px_var(--line)]">
            <div className="flex items-center gap-2 text-[11.5px] text-fg-subtle">
              <FA icon={faBullhorn} />
              <span className="flex-1 font-semibold tracking-wide uppercase">{NOTIFICATION_KINDS.admin.label}</span>
              <span>just now</span>
            </div>
            <div className="mt-2 text-[14px] font-semibold break-words text-fg">{t}</div>
            <div className="mt-1 text-[13.5px] break-words whitespace-pre-wrap text-fg-muted">{b}</div>
          </div>
          <figcaption className="mt-2 text-[12px] text-fg-subtle">In the Notifications inbox, the full message.</figcaption>
        </figure>
      </div>
    </section>
  );
}
