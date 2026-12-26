"use client";
import { useState } from "react";
import { blockSays, drawWidget, type CustomWidgetInput } from "@untitled/logic/customWidgets";
import { useWidgetPreview } from "./queries";
import { useNow, WIDGET_WORDS } from "./useNow";
import WidgetCard from "./WidgetCard";
import WidgetForm from "./WidgetForm";

/** A widget the assistant drafted, drawn with the person's real items on its chat card. "Customise" opens the whole form; nothing is saved until the card's own button. */
export default function WidgetDraft({ widget, onChange }: { widget: CustomWidgetInput; onChange?: (w: CustomWidgetInput) => void }) {
  const { data: feed, isError } = useWidgetPreview(widget);
  const [open, setOpen] = useState(false);
  const now = useNow();
  return (
    <div className="mt-3">
      {feed ? (
        <WidgetCard picture face={drawWidget({ ...feed, title: widget.title, tint: widget.tint, details: widget.details }, now, WIDGET_WORDS)} />
      ) : (
        <div className="grid min-h-[155px] place-items-center rounded-r4 border border-dashed p-4 text-center text-[14px] text-ink-2">{isError ? `${widget.title}: ${widget.blocks.map(blockSays).join(", ")}` : "Loading the preview…"}</div>
      )}
      {onChange && (
        <button type="button" className="mt-2 cursor-pointer text-[13.5px] text-ink-2 underline underline-offset-2 hover:text-ink" onClick={() => setOpen(true)}>
          Customise
        </button>
      )}
      {open && onChange && (
        <WidgetForm
          initial={widget}
          editing
          busy={false}
          error=""
          onClose={() => setOpen(false)}
          onSave={(w) => {
            onChange(w);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
