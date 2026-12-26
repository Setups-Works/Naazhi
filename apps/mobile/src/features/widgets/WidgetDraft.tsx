import { blockSays, drawWidget, type CustomWidgetInput } from "@untitled/logic/customWidgets";
import { useState } from "react";
import { View } from "react-native";

import { useNow, useWidgetPreview, WIDGET_WORDS } from "./queries";
import { WidgetCard } from "./WidgetCard";
import { WidgetForm } from "./WidgetForm";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

/** A widget the assistant drafted, drawn with the person's real items on its chat card. "Customise" opens the whole form; nothing is saved until the card's own button. */
export function WidgetDraft({ widget, onChange }: { widget: CustomWidgetInput; onChange?: (w: CustomWidgetInput) => void }) {
  const { data: feed, isError } = useWidgetPreview(widget);
  const [open, setOpen] = useState(false);
  const now = useNow();
  return (
    <View style={{ gap: 10 }}>
      {feed ? (
        <WidgetCard picture face={drawWidget({ ...feed, title: widget.title, tint: widget.tint, details: widget.details }, now, WIDGET_WORDS)} />
      ) : (
        <AppText variant="small">{isError ? `${widget.title}: ${widget.blocks.map(blockSays).join(", ")}` : "Loading the preview…"}</AppText>
      )}
      {onChange ? <Button title="Customise" kind="secondary" icon="sliders" onPress={() => setOpen(true)} style={{ alignSelf: "flex-start", minHeight: 40 }} /> : null}
      {open && onChange ? (
        <Sheet visible onClose={() => setOpen(false)} title="Customise">
          <WidgetForm
            initial={widget}
            editing
            busy={false}
            error=""
            onCancel={() => setOpen(false)}
            onSave={(w) => {
              onChange(w);
              setOpen(false);
            }}
          />
        </Sheet>
      ) : null}
    </View>
  );
}
