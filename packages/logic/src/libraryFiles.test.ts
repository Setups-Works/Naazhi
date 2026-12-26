import { describe, expect, it } from "vitest";

import { fileCategory, fileSizeLabel, fileTypeLabel, filterFiles, isChecklist } from "./libraryFiles";

const file = (name: string, type: string, size = 10, added = "2026-12-01T00:00:00Z", label = "Note · Trip") => ({ att: { name, type, size, path: name }, added, label });

describe("library files", () => {
  it("sorts files into kinds by type, then by name", () => {
    expect(fileCategory({ name: "a.png", type: "image/png" })).toBe("images");
    expect(fileCategory({ name: "memo.m4a", type: "audio/mp4" })).toBe("audio");
    expect(fileCategory({ name: "costs.xlsx", type: "application/octet-stream" })).toBe("spreadsheets");
    expect(fileCategory({ name: "list.csv", type: "text/csv" })).toBe("spreadsheets");
    expect(fileCategory({ name: "ticket.pdf", type: "application/pdf" })).toBe("documents");
    expect(fileCategory({ name: "x.bin", type: "" })).toBe("other");
  });
  it("labels type and size", () => {
    expect(fileTypeLabel({ name: "a.b.pdf", type: "" })).toBe("PDF");
    expect(fileTypeLabel({ name: "scan", type: "image/png" })).toBe("PNG");
    expect([fileSizeLabel(500), fileSizeLabel(2048), fileSizeLabel(3 * 1048576)]).toEqual(["500 B", "2 KB", "3.0 MB"]);
  });
  it("finds by name or place, and orders without changing the list it was given", () => {
    const all = [file("b.png", "image/png", 5, "2026-12-01T00:00:00Z"), file("a.pdf", "application/pdf", 9, "2026-12-02T00:00:00Z", "Chat · Receipts")];
    const find = (o: Partial<Parameters<typeof filterFiles>[1]>) => filterFiles(all, { query: "", category: "all", sort: "newest", ...o }).map((f) => f.att.name);
    expect(find({})).toEqual(["a.pdf", "b.png"]);
    expect(find({ sort: "oldest" })).toEqual(["b.png", "a.pdf"]);
    expect(find({ sort: "size" })).toEqual(["a.pdf", "b.png"]);
    expect(find({ query: "receipts" })).toEqual(["a.pdf"]);
    expect(find({ category: "images" })).toEqual(["b.png"]);
    expect(all[0]!.att.name).toBe("b.png");
  });
  it("knows a checklist", () => {
    expect(isChecklist("Pack\n- [ ] hat")).toBe(true);
    expect(isChecklist("- hat")).toBe(false);
  });
});
