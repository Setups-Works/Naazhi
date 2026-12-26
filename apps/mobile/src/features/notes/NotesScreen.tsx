import { noteShareUrl, setNoteShared } from "@untitled/api-client";
import { isChecklist, toDate } from "@untitled/logic";
import type { Note } from "@untitled/types";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { runOnJS } from "react-native-worklets";

import { FolderSheet, ManageFoldersSheet } from "./NoteOrganise";
import { useNoteActions, useNoteFolders, useNotes, useTrashActions, useTrashedNotes } from "./queries";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/ui/Markdown";
import { Sheet } from "@/components/ui/Sheet";
import { ShareLinkSheet } from "@/components/ui/ShareLinkSheet";
import { mobileEnv } from "@/config/env";
import { dbQuery } from "@/features/chat/db";
import { NotionImport } from "@/features/settings/pages/NotionImport";
import { usePrefsSave } from "@/features/settings/usePrefsSave";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { NotesAtlas } from "./NotesAtlas";
import { NotesTrash } from "./NotesTrash";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { FilterPills, type PillOption } from "@/components/ui/FilterPills";
import { SearchField } from "@/components/ui/SearchField";
import { Palette, Radius, Space, Tints, themedStyles, Neutral } from "@/constants/theme";
import { api, errorMessage } from "@/lib/api";
import { timeOf } from "@/lib/dates";
import { GlassPill } from "@/components/ui/GlassPill";

const open = (id: string) => router.push({ pathname: "/note/[id]", params: { id } });
const CATEGORIES = ["Others", "Ideas & Creativity", "Personal", "Work", "Learning", "Health"] as const;
type NoteFilter = "all" | "pinned" | "voice" | "checklists";
type NoteSort = "manual" | "edited" | "title";
type NotePosition = { y: number; height: number };

function noteTitle(note: Note) {
  return note.title.trim() || note.body.split("\n").find((line) => line.trim())?.replace(/^[#>*\-\s]+/, "").slice(0, 80) || "Untitled";
}


function editedLabel(iso: string) {
  const date = toDate(iso);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return `Edited ${timeOf(iso)}`;
  return `Edited ${date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}) })}`;
}

/** `edges` lets the stack header own the top inset when Notes is opened as a pushed screen. */
export function NotesScreen({ edges }: { edges?: ("top" | "bottom" | "left" | "right")[] } = {}) {
  const notesQ = useNotes();
  const { create, update } = useNoteActions();
  const { trash, restore } = useTrashActions();
  const trashed = useTrashedNotes();
  const [trashView, setTrashView] = useState(false);
  const [undo, setUndo] = useState<{ ids: string[]; text: string } | null>(null);

  // The "moved to the Trash" bar goes away by itself after a few seconds.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [categories, setCategories] = useState<string[]>([]);
  const [withAttachments, setWithAttachments] = useState(false);
  const [folderOn, setFolderOn] = useState<string | null>(null);
  const [labelsOn, setLabelsOn] = useState<string[]>([]);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [moving, setMoving] = useState<Note | null>(null);
  const folders = useNoteFolders().data ?? [];
  const labels = useMemo(() => [...new Set((notesQ.data ?? []).flatMap((n) => n.labels ?? []))].sort((a, b) => a.localeCompare(b)), [notesQ.data]);
  // A folder deleted here or on another device stops filtering, rather than leaving an empty list.
  const folder = folders.find((f) => f.id === folderOn) ?? null;
  const folderId = folder?.id ?? null;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [atlas, setAtlas] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [actionNote, setActionNote] = useState<Note | null>(null);
  const [shareNote, setShareNote] = useState<Note | null>(null);
  const [notionOpen, setNotionOpen] = useState(false);
  const { prefs, change } = usePrefsSave();
  const [error, setError] = useState("");
  const [sort, setSort] = useState<NoteSort>("manual");
  const [refreshing, setRefreshing] = useState(false);
  const positions = useRef<Record<string, NotePosition>>({});

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await notesQ.refetch();
    setRefreshing(false);
  }, [notesQ]);

  const notes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = notesQ.data ?? [];
    const visible = all.filter((n) =>
      (filter === "all" || (filter === "pinned" ? n.pinned : filter === "voice" ? n.kind === "voice" : isChecklist(n.body))) &&
      (!categories.length || categories.includes(n.category)) &&
      (!withAttachments || n.attachments.length > 0) &&
      (!folderId || n.folder_id === folderId) &&
      labelsOn.every((l) => (n.labels ?? []).includes(l)) &&
      (!q || `${n.title} ${n.body} ${n.category} ${(n.labels ?? []).join(" ")}`.toLowerCase().includes(q)),
    );
    const compare: Record<NoteSort, (a: Note, b: Note) => number> = {
      manual: (a, b) => b.sort_order - a.sort_order,
      edited: (a, b) => toDate(b.updated_at).getTime() - toDate(a.updated_at).getTime(),
      title: (a, b) => noteTitle(a).localeCompare(noteTitle(b)),
    };
    return visible.sort((a, b) => Number(b.pinned) - Number(a.pinned) || compare[sort](a, b));
  }, [notesQ.data, query, filter, categories, withAttachments, sort, folderId, labelsOn]);

  // One line of places to look: the filters, your folders, then the Atlas and the Trash. Picking one leaves the others.
  const pills: PillOption<string>[] = [
    { key: "all", label: "All" },
    { key: "pinned", label: "Pinned" },
    { key: "voice", label: "Voice" },
    { key: "checklists", label: "Checklists" },
    ...folders.map((f) => ({ key: `folder:${f.id}`, label: f.name })),
    { key: "atlas", label: "Atlas" },
    { key: "trash", label: "Trash", count: trashed.data?.length || undefined },
  ];
  const place = trashView ? "trash" : atlas ? "atlas" : folderId ? `folder:${folderId}` : filter;
  function goToPlace(key: string) {
    setTrashView(key === "trash");
    setAtlas(key === "atlas");
    setFolderOn(key.startsWith("folder:") ? key.slice(7) : null);
    setFilter(key === "pinned" || key === "voice" || key === "checklists" ? key : "all");
  }

  const filtersOn = categories.length + Number(withAttachments) + labelsOn.length;
  const canDrag = sort === "manual" && !query.trim() && filter === "all" && !folderId && !filtersOn;

  function recordPosition(id: string, event: LayoutChangeEvent) {
    const { y, height } = event.nativeEvent.layout;
    positions.current[id] = { y, height };
  }

  function finishDrag(note: Note, translationY: number) {
    if (!canDrag) return;
    const start = positions.current[note.id];
    if (!start) return;

    const siblings = notes.filter((item) => item.pinned === note.pinned);
    const projectedCenter = start.y + start.height / 2 + translationY;
    const remaining = siblings.filter((item) => item.id !== note.id);
    const targetIndex = remaining.filter((item) => {
      const position = positions.current[item.id];
      return position && position.y + position.height / 2 < projectedCenter;
    }).length;
    const currentIndex = siblings.findIndex((item) => item.id === note.id);
    if (targetIndex === currentIndex) return;

    const above = remaining[targetIndex - 1];
    const below = remaining[targetIndex];
    const sortOrder = above && below ? (above.sort_order + below.sort_order) / 2 : below ? below.sort_order + 1000 : above ? above.sort_order - 1000 : note.sort_order;
    void changeNote(note.id, { sort_order: sortOrder });
  }

  async function duplicateNote(note: Note) {
    setError("");
    try {
      const copy = await create.mutateAsync({ title: `${noteTitle(note)} (copy)`.slice(0, 200), body: note.body, category: note.category, color: note.color, pinned: false, folder_id: note.folder_id, labels: note.labels });
      open(copy.data.id);
    } catch (e) {
      setError(errorMessage(e, "Couldn’t duplicate that note."));
    }
  }

  function toggleCategory(category: string) {
    setCategories((current) => current.includes(category) ? current.filter((item) => item !== category) : [...current, category]);
  }

  async function changeNote(id: string, changes: { pinned?: boolean; sort_order?: number; folder_id?: string | null }) {
    setError("");
    try {
      await update.mutateAsync({ id, ...changes });
    } catch (e) {
      setError(errorMessage(e, "Couldn’t save that change."));
    }
  }

  async function moveNote(note: Note, direction: -1 | 1) {
    const siblings = (notesQ.data ?? []).filter((item) => item.pinned === note.pinned).sort((a, b) => b.sort_order - a.sort_order);
    const currentIndex = siblings.findIndex((item) => item.id === note.id);
    const nextIndex = Math.max(0, Math.min(siblings.length - 1, currentIndex + direction));
    if (currentIndex < 0 || currentIndex === nextIndex) return;
    const reordered = siblings.filter((item) => item.id !== note.id);
    reordered.splice(nextIndex, 0, note);
    const above = reordered[nextIndex - 1];
    const below = reordered[nextIndex + 1];
    const sortOrder = above && below ? (above.sort_order + below.sort_order) / 2 : below ? below.sort_order + 1000 : above ? above.sort_order - 1000 : note.sort_order;
    await changeNote(note.id, { sort_order: sortOrder });
    setActionNote(null);
  }

  async function moveToTrash(note: Note) {
    setError("");
    try {
      await trash.mutateAsync([note.id]);
      setUndo({ ids: [note.id], text: `“${noteTitle(note)}” moved to the Trash` });
    } catch (e) {
      setError(errorMessage(e, "Couldn’t move that to the Trash."));
    }
  }

  function noteSiblings(note: Note) {
    return (notesQ.data ?? []).filter((item) => item.pinned === note.pinned).sort((a, b) => b.sort_order - a.sort_order);
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing} edges={edges}>
      <PageHeader
        title="Notes"
        subtitle={notesQ.data ? `${notesQ.data.length} ${notesQ.data.length === 1 ? "note" : "notes"}` : undefined}
        right={
          <>
            <GlassPill accessibilityRole="button" accessibilityLabel={`Sort and options, sorted by ${sort}`} onPress={() => setSortOpen(true)} style={styles.optionsButton}>
              <Icon name="ellipsis" size={16} color={Palette.fgMuted} />
            </GlassPill>
            <Button title="New note" icon="plus" onPress={() => open("new")} style={styles.newBtn} />
          </>
        }
      />
      {notesQ.data?.length ? (
        <View style={styles.tools}>
          <SearchField label="Search notes" value={query} onChange={setQuery} />
          <Pressable accessibilityRole="button" accessibilityLabel={filtersOn ? `Filters, ${filtersOn} on` : "Filters"} onPress={() => setFiltersOpen(true)} style={styles.filterButton}>
            <Icon name="sliders" size={16} color={Palette.fgMuted} />
            {filtersOn ? <AppText variant="bodyStrong">{filtersOn}</AppText> : null}
          </Pressable>
        </View>
      ) : null}
      <FilterPills label="Which notes" options={pills} value={place} onChange={goToPlace} />

      <Sheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters">
        {labels.length ? (
          <>
            <AppText variant="label" style={styles.sectionLabel}>Labels</AppText>
            {labels.map((l) => (
              <FilterOption key={l} label={l} selected={labelsOn.includes(l)} onPress={() => setLabelsOn((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]))} />
            ))}
            <View style={styles.separator} />
          </>
        ) : null}
        <AppText variant="label" style={styles.sectionLabel}>Category</AppText>
        {CATEGORIES.map((category) => {
          const selected = categories.includes(category);
          return (
            <Pressable
              key={category}
              accessibilityRole="checkbox"
              accessibilityLabel={category}
              accessibilityState={{ checked: selected }}
              onPress={() => toggleCategory(category)}
              style={styles.filterOption}
            >
              <AppText variant="body">{category}</AppText>
              <View style={[styles.check, selected ? styles.checkSelected : null]}>
                {selected ? <Icon name="check" size={12} color={Palette.onDark} /> : null}
              </View>
            </Pressable>
          );
        })}
        <View style={styles.separator} />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="With attachments"
          accessibilityState={{ checked: withAttachments }}
          onPress={() => setWithAttachments((value) => !value)}
          style={styles.filterOption}
        >
          <AppText variant="body">With attachments</AppText>
          <View style={[styles.check, withAttachments ? styles.checkSelected : null]}>
            {withAttachments ? <Icon name="check" size={12} color={Palette.onDark} /> : null}
          </View>
        </Pressable>
        {filtersOn ? (
          <Pressable accessibilityRole="button" onPress={() => { setCategories([]); setWithAttachments(false); setLabelsOn([]); }} style={styles.clearFilters}>
            <AppText variant="bodyStrong" color={Palette.greenFg}>Clear filters</AppText>
          </Pressable>
        ) : null}
      </Sheet>

      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title="Sort and options">
        <AppText variant="label" style={styles.sectionLabel}>Sort by</AppText>
        {([
          ["manual", "Manual order", "Hold a note’s dots and drag to move it"],
          ["edited", "Last edited", "Recently changed first"],
          ["title", "Title A–Z", "Alphabetical order"],
        ] as const).map(([value, label, hint]) => (
          <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: sort === value }} onPress={() => { setSort(value); setSortOpen(false); }} style={styles.sortOption}>
            <View style={styles.sortCopy}>
              <AppText variant="bodyStrong">{label}</AppText>
              <AppText variant="small" color={Palette.fgSubtle}>{hint}</AppText>
            </View>
            <View style={[styles.radio, sort === value ? styles.radioOn : null]}>{sort === value ? <View style={styles.radioDot} /> : null}</View>
          </Pressable>
        ))}
        <AppText variant="label" style={styles.sectionLabel}>Organise</AppText>
        <OptionAction icon="folder" title="Folders" onPress={() => { setSortOpen(false); setFoldersOpen(true); }} />
        <AppText variant="label" style={styles.sectionLabel}>Import</AppText>
        <OptionAction icon="file-import" title="Import from Notion" onPress={() => { setSortOpen(false); setNotionOpen(true); }} />
      </Sheet>

      <Sheet visible={notionOpen} onClose={() => setNotionOpen(false)} title="Import from Notion">
        <NotionImport
          // The sign-in opens in the app's web sheet, which can't show over this one, so this one closes first.
          onBeforeConnect={() => setNotionOpen(false)}
          onImported={(notes) => void change({ recentImports: [{ at: new Date().toISOString(), source: "Notion", notes, folders: 0 }, ...prefs.recentImports].slice(0, 10) })}
        />
      </Sheet>

      <ManageFoldersSheet visible={foldersOpen} onClose={() => setFoldersOpen(false)} />
      <FolderSheet
        visible={moving !== null}
        value={moving?.folder_id ?? null}
        onPick={(id) => moving && void changeNote(moving.id, { folder_id: id })}
        onClose={() => setMoving(null)}
      />

      {shareNote ? (
        <ShareLinkSheet
          title="Share note"
          noun="this note"
          detail={`It shows “${noteTitle(shareNote)}” without your name, and you can switch it off at any time.`}
          load={async () => (await dbQuery<{ share_token: string | null }[]>({ table: "notes", op: "select", columns: "share_token", filters: [{ column: "id", op: "eq", value: shareNote.id }] }))?.[0]?.share_token ?? null}
          toggle={(on) => setNoteShared(api, shareNote.id, on)}
          urlFor={(t) => noteShareUrl(mobileEnv.apiBaseUrl ?? "", t)}
          onClose={() => setShareNote(null)}
        />
      ) : null}

      {error ? <Banner kind="error">{error}</Banner> : null}
      {undo ? (
        <View style={styles.undo} accessibilityRole="alert">
          <AppText variant="small" color={Palette.fg} style={styles.undoText} numberOfLines={2}>
            {undo.text}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel="Undo" hitSlop={10} onPress={() => { restore.mutate(undo.ids); setUndo(null); }}>
            <AppText variant="bodyStrong">Undo</AppText>
          </Pressable>
        </View>
      ) : null}
      {trashView ? (
        <NotesTrash />
      ) : atlas && notesQ.data ? (
        <NotesAtlas notes={notesQ.data} onOpen={open} />
      ) : notesQ.isPending ? (
        <LoadingState />
      ) : notesQ.isError ? (
        <ErrorState message={errorMessage(notesQ.error)} onRetry={() => void notesQ.refetch()} />
      ) : notes.length ? (
        <View style={styles.noteList}>
          {notes.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              canDrag={canDrag}
              onLayout={(event) => recordPosition(n.id, event)}
              onDragFinish={(translationY) => finishDrag(n, translationY)}
              onOpen={() => open(n.id)}
              onAction={() => setActionNote(n)}
              folder={folders.find((f) => f.id === n.folder_id)?.name}
            />
          ))}
        </View>
      ) : notesQ.data?.length ? (
        <EmptyState icon="magnifying-glass" title="No notes match those filters" hint="Try changing or clearing your filters." />
      ) : (
        <EmptyState
          icon="note-sticky"
          title="No notes yet"
          hint="Capture an idea, a link, anything you want to keep."
          action={{ title: "New note", onPress: () => open("new") }}
        />
      )}

      <Sheet visible={actionNote !== null} onClose={() => setActionNote(null)} title={actionNote ? noteTitle(actionNote) : "Note options"}>
        {actionNote ? (
          <View style={styles.noteActions}>
            <OptionAction icon="thumbtack" title={actionNote.pinned ? "Unpin note" : "Pin note"} onPress={() => { const note = actionNote; setActionNote(null); void changeNote(note.id, { pinned: !note.pinned }); }} />
            <OptionAction icon="folder" title="Move to folder" onPress={() => { const note = actionNote; setActionNote(null); setMoving(note); }} />
            <OptionAction icon="share-nodes" title="Share link" onPress={() => { const note = actionNote; setActionNote(null); setShareNote(note); }} />
            <OptionAction icon="clone" title="Duplicate" onPress={() => { const note = actionNote; setActionNote(null); void duplicateNote(note); }} />
            <OptionAction icon="arrow-up" title="Move up" disabled={sort !== "manual" || noteSiblings(actionNote)[0]?.id === actionNote.id} onPress={() => void moveNote(actionNote, -1)} />
            <OptionAction icon="arrow-down" title="Move down" disabled={sort !== "manual" || noteSiblings(actionNote).slice(-1)[0]?.id === actionNote.id} onPress={() => void moveNote(actionNote, 1)} />
            <OptionAction icon="trash" title="Move to Trash" onPress={() => { const note = actionNote; setActionNote(null); void moveToTrash(note); }} />
          </View>
        ) : null}
      </Sheet>

    </Screen>
  );
}

function FilterOption({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: selected }} onPress={onPress} style={styles.filterOption}>
      <AppText variant="body">{label}</AppText>
      <View style={[styles.check, selected ? styles.checkSelected : null]}>{selected ? <Icon name="check" size={12} color={Palette.onDark} /> : null}</View>
    </Pressable>
  );
}

function NoteCard({
  note,
  canDrag,
  onLayout,
  onDragFinish,
  onOpen,
  onAction,
  folder,
}: {
  note: Note;
  canDrag: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
  onDragFinish: (translationY: number) => void;
  onOpen: () => void;
  onAction: () => void;
  folder?: string;
}) {
  const dragY = useSharedValue(0);
  const dragActive = useSharedValue(0);
  const animatedCardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }],
    zIndex: dragActive.value,
    elevation: dragActive.value ? 5 : 0,
    opacity: dragActive.value ? 0.9 : 1,
  }));
  const dragGesture = Gesture.Pan()
    .enabled(canDrag)
    .activateAfterLongPress(250)
    .onStart(() => {
      // Reanimated shared values are updated on the UI thread during the gesture.
      // eslint-disable-next-line react-hooks/immutability
      dragActive.value = 1;
    })
    .onUpdate((event) => {
      // This shared value is owned by Reanimated and updated on the UI thread.
      // eslint-disable-next-line react-hooks/immutability
      dragY.value = event.translationY;
    })
    .onEnd((event) => runOnJS(onDragFinish)(event.translationY))
    .onFinalize(() => {
      // This shared value is owned by Reanimated and updated on the UI thread.
      // eslint-disable-next-line react-hooks/immutability
      dragY.value = withSpring(0);
      // eslint-disable-next-line react-hooks/immutability
      dragActive.value = 0;
    });
  const tone = note.color ?? null;
  const tint = tone ? Tints[tone] : Neutral;
  // "Others" is what a note gets when nobody picked a category, so it says nothing worth a line.
  const about = [editedLabel(note.updated_at), folder, note.category && note.category !== "Others" ? note.category : null, ...(note.labels ?? [])].filter(Boolean).join(" · ");
  return (
    <Animated.View onLayout={onLayout} style={animatedCardStyle}>
      <Card tone={tone} onPress={onOpen} accessibilityLabel={`Open note: ${noteTitle(note)}`} style={styles.noteCard}>
        <View style={styles.cardTop}>
          {note.kind === "voice" ? <Icon name="wave-square" size={14} color={tint.fg} /> : null}
          <AppText variant="heading" numberOfLines={1} style={styles.noteTitle}>{noteTitle(note)}</AppText>
          {note.pinned ? <Icon name="thumbtack" size={13} color={tint.fg} /> : null}
          <GestureDetector gesture={dragGesture}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Options for ${noteTitle(note)}`}
              accessibilityHint={canDrag ? "Opens note options. Hold and drag to change the order." : "Opens note options."}
              onPress={onAction}
              style={styles.cardIconButton}
            >
              <Icon name="ellipsis" size={16} color={Palette.fgSubtle} />
            </Pressable>
          </GestureDetector>
        </View>
        {note.body.trim() ? <View style={styles.preview} pointerEvents="none"><Markdown text={note.body} /></View> : null}
        <View style={styles.about}>
          {note.attachments.length ? <Icon name="paperclip" size={12} color={Palette.fgSubtle} /> : null}
          <AppText variant="small" color={Palette.fgSubtle} numberOfLines={1} style={styles.aboutText}>
            {about}
          </AppText>
        </View>
      </Card>
    </Animated.View>
  );
}

function OptionAction({ icon, title, onPress, disabled = false }: { icon: "thumbtack" | "folder" | "clone" | "arrow-up" | "arrow-down" | "share-nodes" | "file-import" | "trash"; title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.optionAction, disabled ? styles.optionDisabled : null]}>
      <Icon name={icon} size={16} color={Palette.fgSubtle} />
      <AppText variant="body">{title}</AppText>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  newBtn: { minHeight: 38, paddingHorizontal: 14 },
  optionsButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: Radius.r1, borderWidth: 1, borderColor: Palette.glassRing, backgroundColor: Palette.glassHi },
  sectionLabel: { marginBottom: 4 },
  filterOption: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  check: { width: 22, height: 22, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Palette.lineStrong },
  checkSelected: { borderColor: Palette.fillDark, backgroundColor: Palette.fillDark },
  separator: { height: 1, backgroundColor: Palette.line, marginVertical: 6 },
  clearFilters: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  noteCard: { gap: 6, paddingHorizontal: 16, paddingVertical: 14 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  about: { flexDirection: "row", alignItems: "center", gap: 6 },
  aboutText: { flex: 1 },
  tools: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  filterButton: { minHeight: 44, minWidth: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12, borderRadius: Radius.r1, borderWidth: 1, borderColor: Palette.line },
  cardIconButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center", marginRight: -8, marginVertical: -6 },
  noteTitle: { flex: 1, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  preview: { maxHeight: 68, overflow: "hidden" },
  optionAction: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 8 },
  optionDisabled: { opacity: 0.45 },
  noteActions: { gap: 2 },
  undo: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: Radius.r2, borderWidth: 1, borderColor: Palette.lineStrong, backgroundColor: Palette.surfaceMuted },
  undoText: { flex: 1 },
  noteList: { width: "100%", gap: 10 },
  sortOption: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 12 },
  sortCopy: { flex: 1, gap: 2 },
  radio: { width: 22, height: 22, borderWidth: 1, borderColor: Palette.lineStrong, borderRadius: Radius.pill, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: Palette.greenFg },
  radioDot: { width: 12, height: 12, borderRadius: Radius.pill, backgroundColor: Palette.greenFg },
}));
