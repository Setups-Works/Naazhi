import { useState } from "react";

import { Button } from "./Button";
import { Sheet } from "./Sheet";
import { TextField } from "./TextField";

/** A one-field prompt in a sheet (the app never uses native `prompt`). The field starts from `initial` each time it opens. */
export function PromptSheet({
  visible,
  title,
  label,
  initial = "",
  cta = "Save",
  maxLength = 80,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  label: string;
  initial?: string;
  cta?: string;
  maxLength?: number;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {visible ? <Form label={label} initial={initial} cta={cta} maxLength={maxLength} onSubmit={onSubmit} /> : null}
    </Sheet>
  );
}

function Form({ label, initial, cta, maxLength, onSubmit }: { label: string; initial: string; cta: string; maxLength: number; onSubmit: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <TextField
        label={label}
        value={value}
        onChangeText={setValue}
        autoFocus
        maxLength={maxLength}
        returnKeyType="done"
        // The event's own text: autocorrect can change the last word after `value` was read.
        onSubmitEditing={(e) => e.nativeEvent.text.trim() && onSubmit(e.nativeEvent.text.trim())}
      />
      <Button title={cta} disabled={!value.trim()} onPress={() => onSubmit(value.trim())} style={{ marginTop: 14 }} />
    </>
  );
}
