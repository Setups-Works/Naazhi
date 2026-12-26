import { FILE_CATEGORIES, FILE_SORTS, fileCategory, fileSizeLabel, fileTypeLabel, filterFiles, type FileCategory, type FileSort } from "@untitled/logic";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { FileSheet } from "./FileSheet";
import { useLibraryActions, useLibraryFiles, type LibraryFile } from "./queries";
import { AppText } from "@/components/ui/AppText";
import { useConfirm } from "@/components/ui/Confirm";
import { FilterPills, type PillOption } from "@/components/ui/FilterPills";
import { Icon, type IconName } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { PromptSheet } from "@/components/ui/PromptSheet";
import { Screen } from "@/components/ui/Screen";
import { SearchField } from "@/components/ui/SearchField";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { Palette, Radius, Space, themedStyles } from "@/constants/theme";
import { useSignedUrls } from "@/features/attachments/useSignedUrls";
import { errorMessage } from "@/lib/api";
import { useLayout } from "@/lib/layout";

const ICONS: Record<FileCategory, IconName> = { images: "image", audio: "wave-square", documents: "file-lines", spreadsheets: "table", other: "file" };

function goTo(file: LibraryFile) {
  if (file.source === "note") router.push({ pathname: "/note/[id]", params: { id: file.openId } });
  else if (file.source === "journal") router.push({ pathname: "/journal/[id]", params: { id: file.openId } });
  else router.navigate({ pathname: "/chat", params: { chat: file.openId } });
}

/** Every file from your notes, journal and chats, in one place: the web Library, with the same filters and actions. */
export function LibraryScreen() {
  const { files, pending, failed, refetch } = useLibraryFiles();
  const { rename, remove } = useLibraryActions();
  const { ask, dialog } = useConfirm();
  const { size } = useLayout();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FileCategory | "all">("all");
  const [sort, setSort] = useState<FileSort>("newest");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<LibraryFile | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const urls = useSignedUrls(useMemo(() => files.map((f) => f.att), [files]));

  const shown = useMemo(() => filterFiles(files, { query, category, sort }), [files, query, category, sort]);
  const total = files.reduce((sum, f) => sum + (f.att.size || 0), 0);
  // Only the kinds there are, so no filter leads to an empty page.
  const pills = useMemo<PillOption<FileCategory | "all">[]>(() => {
    const kinds = new Set(files.map((f) => fileCategory(f.att)));
    return [{ key: "all", label: "All" }, ...FILE_CATEGORIES.filter((c) => kinds.has(c.key))];
  }, [files]);
  const current = files.find((f) => f.key === openKey) ?? null;
  const nextSort = FILE_SORTS[(FILE_SORTS.findIndex((s) => s.key === sort) + 1) % FILE_SORTS.length]!;
  const columns = size === "compact" ? 2 : 3;

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);
  const close = () => {
    setOpenKey(null);
    setError("");
  };

  async function askDelete(file: LibraryFile) {
    close();
    const yes = await ask({ title: "Delete this file?", body: `“${file.att.name}” will be permanently deleted. This can’t be undone.`, confirmLabel: "Delete file", danger: true });
    if (!yes) return;
    try {
      await remove.mutateAsync(file);
    } catch (e) {
      setOpenKey(file.key);
      setError(errorMessage(e, "Couldn’t delete that file."));
    }
  }

  async function saveName(name: string) {
    const file = renaming;
    setRenaming(null);
    if (!file || name === file.att.name) return;
    try {
      await rename.mutateAsync({ file, name });
    } catch (e) {
      setOpenKey(file.key);
      setError(errorMessage(e, "Couldn’t rename that file."));
    }
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {dialog}
      <PageHeader title="Library" subtitle={pending ? "Loading your files…" : files.length ? `${files.length} ${files.length === 1 ? "file" : "files"} · ${fileSizeLabel(total)}` : "Every file you’ve attached, in one place."} />
      {files.length ? (
        <>
          <View style={styles.tools}>
            <SearchField label="Search files" value={query} onChange={setQuery} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Sorted by ${sort}. Sort by ${nextSort.label}`} onPress={() => setSort(nextSort.key)} style={styles.sort}>
              <AppText variant="body">{FILE_SORTS.find((s) => s.key === sort)!.label}</AppText>
            </Pressable>
          </View>
          <FilterPills label="Kind of file" options={pills} value={category} onChange={setCategory} />
        </>
      ) : null}
      {pending ? (
        <LoadingState />
      ) : failed && !files.length ? (
        <ErrorState message="Check your connection and try again." onRetry={() => void refresh()} />
      ) : !files.length ? (
        <EmptyState icon="layer-group" title="No files yet" hint="Pictures, voice notes and documents you add to notes, journal entries and chats show up here." />
      ) : !shown.length ? (
        <EmptyState icon="magnifying-glass" title="Nothing matches" hint="Try another word or another kind of file." action={{ title: "Clear", onPress: () => { setQuery(""); setCategory("all"); } }} />
      ) : (
        <View style={styles.grid}>
          {shown.map((f) => {
            const uri = urls.data?.[f.att.path];
            const kind = fileCategory(f.att);
            return (
              <View key={f.key} style={[styles.cell, { width: `${100 / columns}%` }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${f.att.name}, ${f.label}`}
                  onPress={() => setOpenKey(f.key)}
                  style={({ pressed }) => [styles.tile, pressed ? styles.pressed : null]}
                >
                  <View style={styles.thumb}>
                    {kind === "images" && uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" /> : <Icon name={ICONS[kind]} size={26} color={Palette.fgSubtle} />}
                  </View>
                  <View style={styles.about}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {f.att.name}
                    </AppText>
                    <AppText variant="small" color={Palette.fgSubtle} numberOfLines={1}>
                      {fileTypeLabel(f.att)} · {fileSizeLabel(f.att.size)}
                    </AppText>
                    <AppText variant="small" color={Palette.fgSubtle} numberOfLines={1}>
                      {f.label}
                    </AppText>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
      <FileSheet
        file={current}
        uri={current ? urls.data?.[current.att.path] : undefined}
        error={error}
        onGo={() => { const file = current; close(); if (file) goTo(file); }}
        onRename={() => { const file = current; close(); setRenaming(file); }}
        onDelete={() => current && void askDelete(current)}
        onClose={close}
      />
      <PromptSheet visible={renaming !== null} title="Rename file" label="File name" initial={renaming?.att.name} maxLength={200} onSubmit={(name) => void saveName(name)} onClose={() => setRenaming(null)} />
    </Screen>
  );
}

const GAP = 12;
const styles = themedStyles(() => ({
  tools: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  sort: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: Radius.r1, borderWidth: 1, borderColor: Palette.line },
  grid: { flexDirection: "row", flexWrap: "wrap", margin: -GAP / 2 },
  cell: { padding: GAP / 2 },
  tile: { borderRadius: Radius.r2, borderWidth: 1, borderColor: Palette.line, backgroundColor: Palette.surface, overflow: "hidden" },
  pressed: { opacity: 0.82 },
  thumb: { width: "100%", aspectRatio: 1.25, alignItems: "center", justifyContent: "center", backgroundColor: Palette.surfaceMuted },
  image: { width: "100%", height: "100%" },
  about: { gap: 2, padding: 12 },
}));
