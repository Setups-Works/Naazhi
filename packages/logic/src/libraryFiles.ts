import type { Attachment } from "@untitled/types";

/** What kind of file it is, for the Library's filters on web and in the app. */
export type FileCategory = "images" | "audio" | "documents" | "spreadsheets" | "other";
export const FILE_CATEGORIES: { key: FileCategory; label: string }[] = [
  { key: "images", label: "Images" },
  { key: "audio", label: "Audio" },
  { key: "documents", label: "Documents" },
  { key: "spreadsheets", label: "Spreadsheets" },
  { key: "other", label: "Other" },
];

export type FileSort = "newest" | "oldest" | "name" | "size";
export const FILE_SORTS: { key: FileSort; label: string }[] = [
  { key: "newest", label: "Newest" },
  { key: "oldest", label: "Oldest" },
  { key: "name", label: "Name" },
  { key: "size", label: "Size" },
];

export function fileCategory(file: Pick<Attachment, "name" | "type">): FileCategory {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (type.startsWith("image/")) return "images";
  if (type.startsWith("audio/")) return "audio";
  if (type.includes("spreadsheet") || type.includes("excel") || type === "text/csv" || /\.(csv|xlsx?|ods|tsv)$/.test(name)) return "spreadsheets";
  if (type.includes("pdf") || type.includes("word") || type.startsWith("text/") || type.includes("document") || /\.(pdf|docx?|txt|md|rtf|pptx?)$/.test(name)) return "documents";
  return "other";
}

/** "PDF", "PNG": the name's ending, or the type when the name has none. */
export const fileTypeLabel = (file: Pick<Attachment, "name" | "type">) =>
  (file.name.includes(".") ? file.name.split(".").pop()! : (file.type.split("/")[1] ?? "file")).toUpperCase().slice(0, 5);

export const fileSizeLabel = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : bytes >= 1024 ? `${Math.round(bytes / 1024)} KB` : `${bytes} B`);

/** The files that match what was typed (the file's name or where it is) and the chosen kind, in the chosen order. */
export function filterFiles<T extends { att: Attachment; added: string; label: string }>(files: T[], { query, category, sort }: { query: string; category: FileCategory | "all"; sort: FileSort }): T[] {
  const q = query.trim().toLowerCase();
  const by: Record<FileSort, (a: T, b: T) => number> = {
    newest: (a, b) => +new Date(b.added) - +new Date(a.added),
    oldest: (a, b) => +new Date(a.added) - +new Date(b.added),
    name: (a, b) => a.att.name.localeCompare(b.att.name),
    size: (a, b) => b.att.size - a.att.size,
  };
  return files.filter((f) => (category === "all" || fileCategory(f.att) === category) && (!q || `${f.att.name} ${f.label}`.toLowerCase().includes(q))).sort(by[sort]);
}

/** A note counts as a checklist when it has at least one tick box. */
export const isChecklist = (body: string) => /^\s*[-*] \[[ xX]\] /m.test(body);
