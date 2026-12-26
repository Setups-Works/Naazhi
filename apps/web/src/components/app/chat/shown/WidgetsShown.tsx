"use client";
import { faTableColumns } from "@fortawesome/free-solid-svg-icons";
import { widgetSays } from "@untitled/logic/customWidgets";
import { useWidgets } from "../../../../features/widgets/queries";
import ShownGroup, { ShownEmpty, ShownRow } from "./ShownGroup";

/** The person's own widgets in a chat; Workspace is where they are changed. */
export default function WidgetsShown() {
  const { data, isPending, isError } = useWidgets();
  return (
    <ShownGroup tone="green" icon={faTableColumns} title="Your widgets" openLabel="Open widgets" openHref="/dashboard/workspace">
      {isPending && <ShownEmpty>Loading…</ShownEmpty>}
      {isError && <ShownEmpty>Couldn’t load your widgets.</ShownEmpty>}
      {data?.length === 0 && <ShownEmpty>None yet. Say what one should show.</ShownEmpty>}
      {data?.map((w) => (
        <ShownRow key={w.id} href="/dashboard/workspace" label={`Open ${w.title}`}>
          <span className="text-[14.5px] font-medium">{w.title}</span>
          <span className="text-[12px] text-fg-subtle">{widgetSays(w)}</span>
        </ShownRow>
      ))}
    </ShownGroup>
  );
}
