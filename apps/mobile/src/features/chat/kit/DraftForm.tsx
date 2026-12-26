import { clockLabel, reminderTimes } from "@untitled/logic";
import { draftFields, type ChatAction } from "@untitled/validation";
import { View } from "react-native";

import { DateField } from "@/components/ui/DatePicker";
import { PickerField } from "@/components/ui/PickerField";
import { TextField } from "@/components/ui/TextField";

/** The fields of a draft, open for changes on its card. Nothing is saved or sent from here: the card's own button does that. */
export function DraftForm({ action, values, onChange }: { action: ChatAction; values: Record<string, string>; onChange: (next: Record<string, string>) => void }) {
  return (
    <View style={{ gap: 12 }}>
      {draftFields(action).map((f) => {
        const value = values[f.name] ?? f.value;
        const set = (v: string) => onChange({ ...values, [f.name]: v });
        if (f.type === "date") return <DateField key={f.name} label={f.label} value={value || null} clearable={!f.required} onChange={(iso) => set(iso ?? "")} />;
        if (f.type === "time")
          return (
            <PickerField
              key={f.name}
              label={f.label}
              value={value}
              options={[{ value: "", label: "No time" }, ...reminderTimes(value || null).map((t) => ({ value: t, label: clockLabel(t) }))]}
              onChange={set}
            />
          );
        return (
          <TextField
            key={f.name}
            label={f.label}
            value={value}
            onChangeText={set}
            multiline={f.type === "area"}
            maxLength={f.type === "area" ? 10_000 : 320}
            {...(f.type === "email" ? { keyboardType: "email-address" as const, autoCapitalize: "none" as const, autoCorrect: false, placeholder: "name@example.com" } : {})}
          />
        );
      })}
    </View>
  );
}
