import { describe, expect, it } from "vitest";
import { actionEvent, actionReporter } from "./actionEvent";

const ok = (method: string, path: string, body?: unknown) => actionEvent({ method, path, body, ok: true, status: 200 });

describe("actionEvent", () => {
  it("names a database write by table and operation, and ignores reads", () => {
    expect(ok("POST", "/api/v1/db", JSON.stringify({ table: "notes", op: "insert", values: { body: "secret" } }))).toEqual({ name: "notes_insert", params: { area: "notes" } });
    expect(ok("POST", "/api/v1/db", { table: "notes", op: "select" })).toBeNull();
    expect(ok("GET", "/api/v1/billing")).toBeNull();
  });
  it("never carries ids, tokens, file names or text", () => {
    expect(ok("PATCH", "https://x.test/api/v1/tasks/3f2b8c1e-1111-2222-3333-444455556666?q=milk")?.name).toBe("tasks_update");
    expect(ok("PUT", "/api/v1/storage/o/note-files/user123/chat/private-plan.pdf")?.name).toBe("file_upload");
    expect(ok("POST", "/api/v1/shared-chats/AbC123tok/continue")?.name).toBe("shared_chats_continue");
    expect(ok("POST", "/api/v1/billing/checkout", { planId: "subscription" })?.name).toBe("billing_checkout");
  });
  it("reports a failure with its status, and skips housekeeping", () => {
    expect(actionEvent({ method: "POST", path: "/api/v1/ai/chat", ok: false, status: 403 })).toEqual({ name: "action_failed", params: { area: "ai", action: "ai_chat", status: 403 } });
    expect(ok("POST", "/api/v1/visits")).toBeNull();
  });
  it("counts a repeated action once per quiet period", () => {
    let t = 0;
    const seen: string[] = [];
    const report = actionReporter((e) => seen.push(e.name), 1000, () => t);
    const call = { method: "DELETE", path: "/api/v1/notes/1", ok: true, status: 200 };
    report(call);
    report(call);
    t = 1500;
    report(call);
    expect(seen).toEqual(["notes_delete", "notes_delete"]);
  });
});
