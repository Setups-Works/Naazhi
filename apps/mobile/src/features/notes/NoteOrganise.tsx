import { useState } from "react";
import { Pressable, View } from "react-native";

import { LABEL_MAX, LABELS_MAX, useFolderActions, useNoteFolders, type NoteFolder } from "./queries";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { Palette, themedStyles } from "@/constants/theme";
import { errorMessage } from "@/lib/api";

const FOLDER_MAX = 60;

function PickRow({ label, on, role, onPress }: { label: string; on: boolean; role: "radio" | "checkbox"; onPress: () => void }) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={styles.row}>
      <AppText variant="body" style={styles.flex} numberOfLines={1}>
        {label}
      </AppText>
      {on ? <Icon name="check" size={15} color={Palette.greenFg} /> : null}
    </Pressable>
  );
}

function AddField({ label, cta, maxLength, busy = false, onAdd }: { label: string; cta: string; maxLength: number; busy?: boolean; onAdd: (v: string) => void }) {
  const [value, setValue] = useState("");
  const submit = (typed: string = value) => {
    const v = typed.trim();
    if (!v || busy) return;
    onAdd(v);
    setValue("");
  };
  return (
    <View style={styles.add}>
      <View style={styles.flex}>
        <TextField label={label} value={value} onChangeText={setValue} maxLength={maxLength} autoCorrect={false} returnKeyType="done" onSubmitEditing={(e) => submit(e.nativeEvent.text)} />
      </View>
      <Button title={cta} kind="secondary" loading={busy} disabled={!value.trim()} onPress={() => submit()} />
    </View>
  );
}

/** Files a note in a folder (or none); a new folder can be made on the spot and is chosen at once. */
export function FolderSheet({ visible, value, onPick, onClose }: { visible: boolean; value: string | null; onPick: (id: string | null) => void; onClose: () => void }) {
  const folders = useNoteFolders().data ?? [];
  const { add } = useFolderActions();
  const [error, setError] = useState("");
  const pick = (id: string | null) => {
    onPick(id);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Move to folder">
      <PickRow role="radio" label="No folder" on={value === null} onPress={() => pick(null)} />
      {folders.map((f) => (
        <PickRow key={f.id} role="radio" label={f.name} on={value === f.id} onPress={() => pick(f.id)} />
      ))}
      {error ? <Banner kind="error">{error}</Banner> : null}
      <AddField
        label="New folder"
        cta="Create"
        maxLength={FOLDER_MAX}
        busy={add.isPending}
        onAdd={(name) => {
          setError("");
          add.mutate(name, { onSuccess: (f) => f && pick(f.id), onError: (e) => setError(errorMessage(e, "Couldn’t create that folder.")) });
        }}
      />
    </Sheet>
  );
}

/** Chooses a note's labels from the ones already in use, or adds a new one. */
export function LabelsSheet({ visible, value, known, onChange, onClose }: { visible: boolean; value: string[]; known: string[]; onChange: (labels: string[]) => void; onClose: () => void }) {
  const all = [...new Set([...known, ...value])].sort((a, b) => a.localeCompare(b));
  const full = value.length >= LABELS_MAX;
  const has = (l: string) => value.some((x) => x.toLowerCase() === l.toLowerCase());
  return (
    <Sheet visible={visible} onClose={onClose} title="Labels">
      {all.map((l) => {
        const on = value.includes(l);
        return <PickRow key={l} role="checkbox" label={l} on={on} onPress={() => (on ? onChange(value.filter((x) => x !== l)) : full ? undefined : onChange([...value, l]))} />;
      })}
      {full ? (
        <AppText variant="small">{`A note can have up to ${LABELS_MAX} labels.`}</AppText>
      ) : (
        <AddField label="Add a label" cta="Add label" maxLength={LABEL_MAX} onAdd={(l) => (has(l) ? undefined : onChange([...value, all.find((x) => x.toLowerCase() === l.toLowerCase()) ?? l]))} />
      )}
    </Sheet>
  );
}

/** Creates, renames and deletes folders. Everything happens inside the one sheet: a second one can't open over it on iPhone. */
export function ManageFoldersSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Folders">
      {visible ? <Manage /> : null}
    </Sheet>
  );
}

function Manage() {
  const folders = useNoteFolders().data ?? [];
  const { add, rename, remove } = useFolderActions();
  const [open, setOpen] = useState<{ id: string; mode: "rename" | "delete" } | null>(null);
  const [error, setError] = useState("");
  const done = (message: string) => ({
    onSuccess: () => setOpen(null),
    onError: (e: unknown) => setError(errorMessage(e, message)),
  });
  return (
    <>
      {folders.length === 0 ? <AppText variant="small">No folders yet</AppText> : null}
      {folders.map((f) =>
        open?.id !== f.id ? (
          <View key={f.id} style={styles.row}>
            <AppText variant="body" style={styles.flex} numberOfLines={1}>
              {f.name}
            </AppText>
            <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${f.name}`} onPress={() => setOpen({ id: f.id, mode: "rename" })} style={styles.icon}>
              <Icon name="pen" size={15} color={Palette.fgMuted} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${f.name}`} onPress={() => setOpen({ id: f.id, mode: "delete" })} style={styles.icon}>
              <Icon name="trash" size={15} color={Palette.clayFg} />
            </Pressable>
          </View>
        ) : open.mode === "rename" ? (
          <Rename key={f.id} folder={f} busy={rename.isPending} onSave={(name) => rename.mutate({ id: f.id, name }, done("Couldn’t rename that folder."))} />
        ) : (
          <View key={f.id} style={styles.confirm}>
            <AppText variant="body">{`“${f.name}” will be deleted. Its notes aren’t lost — they move out of the folder.`}</AppText>
            <View style={styles.buttons}>
              <Button title="Cancel" kind="secondary" onPress={() => setOpen(null)} style={styles.flex} />
              <Button title="Delete folder" kind="danger" loading={remove.isPending} onPress={() => remove.mutate(f.id, done("Couldn’t delete that folder."))} style={styles.flex} />
            </View>
          </View>
        ),
      )}
      {error ? <Banner kind="error">{error}</Banner> : null}
      <AddField label="New folder" cta="Create" maxLength={FOLDER_MAX} busy={add.isPending} onAdd={(name) => add.mutate(name, done("Couldn’t create that folder."))} />
    </>
  );
}

function Rename({ folder, busy, onSave }: { folder: NoteFolder; busy: boolean; onSave: (name: string) => void }) {
  const [name, setName] = useState(folder.name);
  const save = (typed: string = name) => typed.trim() && onSave(typed.trim());
  return (
    <View style={styles.add}>
      <View style={styles.flex}>
        <TextField label="Folder name" value={name} onChangeText={setName} maxLength={FOLDER_MAX} autoFocus autoCorrect={false} returnKeyType="done" onSubmitEditing={(e) => save(e.nativeEvent.text)} />
      </View>
      <Button title="Save" loading={busy} disabled={!name.trim()} onPress={() => save()} />
    </View>
  );
}

const styles = themedStyles(() => ({
  flex: { flex: 1 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  add: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingTop: 10 },
  confirm: { gap: 12, paddingVertical: 10 },
  buttons: { flexDirection: "row", gap: 10 },
}));
