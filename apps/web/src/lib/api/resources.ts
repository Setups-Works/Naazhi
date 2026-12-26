import { z } from "zod";

/**
 * The three main kinds of item, as REST resources: /api/v1/notes, /api/v1/tasks and /api/v1/journal.
 * One definition drives the route handlers (validation, columns, ordering) and the OpenAPI description, so they cannot disagree.
 * Privacy is enforced by the database (row-level security): every call runs as the signed-in user.
 */
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const attachment = z.object({ path: z.string(), name: z.string(), type: z.string(), size: z.number() });
const tone = z.enum(["violet", "blue", "green", "amber", "clay", "sand", "mint", "gold"]);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/);
const recurrence = z.string().regex(/^(daily|weekdays|weekly|biweekly|monthly|yearly|nth:([1-4]|last):(sun|mon|tue|wed|thu|fri|sat))$/);

export type ResourceDef = {
  key: "notes" | "tasks" | "journal";
  path: string;
  table: string;
  tag: string;
  singular: string;
  columns: string;
  /** Sort order of the list, newest or most relevant first. */
  order: { column: string; ascending: boolean }[];
  /** Query parameters the list accepts besides limit and offset (each filters by equality on that column). */
  filters: Record<string, "boolean" | "string" | "date">;
  row: z.ZodObject;
  create: z.ZodObject;
  update: z.ZodObject;
};

const noteRow = z.object({
  id: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  category: z.string(),
  pinned: z.boolean(),
  kind: z.enum(["text", "voice"]),
  sort_order: z.number(),
  color: tone.nullable(),
  attachments: z.array(attachment),
  folder_id: z.string().uuid().nullable(),
  labels: z.array(z.string()),
  created_at: z.string(),
  updated_at: z.string(),
});
// The `…Fields` shapes carry no defaults: Zod fills `.default()` in even under `.partial()`, so building an update from a create
// schema would blank every text the PATCH left out (pinning a note erased it). Defaults belong to the create schemas only.
const noteFields = z.object({
  title: z.string().max(200),
  body: z.string().max(100_000),
  category: z.string().max(60).optional(),
  pinned: z.boolean().optional(),
  color: tone.nullable().optional(),
  folder_id: z.string().uuid().nullable().optional(),
  labels: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
});
const noteCreate = noteFields.extend({ title: noteFields.shape.title.default(""), body: noteFields.shape.body.default("") });

const taskRow = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  priority: z.number().int().min(1).max(5),
  list_id: z.string().uuid().nullable(),
  due_date: date.nullable(),
  start_date: date.nullable().optional(),
  done: z.boolean(),
  done_at: z.string().nullable(),
  cancelled: z.boolean(),
  archived: z.boolean(),
  recurrence: recurrence.nullable(),
  remind_time: clock.nullable().optional(),
  parent_id: z.string().uuid().nullable().optional(),
  created_at: z.string(),
});
const taskFields = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(5000),
  priority: z.number().int().min(1).max(5).optional(),
  start_date: date.nullable().optional(),
  list_id: z.string().uuid().nullable().optional(),
  due_date: date.nullable().optional(),
  recurrence: recurrence.nullable().optional(),
  remind_time: clock.nullable().optional(),
  /** Makes it a sub-task of another of the person's to-dos (the database checks whose it is). */
  parent_id: z.string().uuid().nullable().optional(),
});
const taskCreate = taskFields.extend({ description: taskFields.shape.description.default("") });

const journalRow = z.object({
  id: z.string().uuid(),
  entry_date: date,
  body: z.string(),
  kind: z.enum(["text", "voice"]),
  attachments: z.array(attachment),
  share_token: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
const journalCreate = z.object({
  entry_date: date,
  body: z.string().max(50_000).default(""),
  kind: z.enum(["text", "voice"]).optional(),
});

export const RESOURCES: ResourceDef[] = [
  {
    key: "notes",
    path: "/api/v1/notes",
    table: "notes",
    tag: "Notes",
    singular: "note",
    columns: "id,title,body,category,pinned,kind,sort_order,color,attachments,folder_id,labels,created_at,updated_at",
    order: [{ column: "updated_at", ascending: false }],
    filters: { pinned: "boolean", category: "string", folder_id: "string" },
    row: noteRow,
    create: noteCreate,
    update: noteFields.partial().extend({ sort_order: z.number().optional(), attachments: z.array(attachment).optional() }),
  },
  {
    key: "tasks",
    path: "/api/v1/tasks",
    table: "tasks",
    tag: "To-do",
    singular: "to-do",
    columns: "id,title,description,priority,list_id,due_date,start_date,remind_time,done,done_at,cancelled,archived,recurrence,parent_id,created_at",
    order: [{ column: "created_at", ascending: true }],
    filters: { done: "boolean", archived: "boolean", cancelled: "boolean", due_date: "date", list_id: "string" },
    row: taskRow,
    create: taskCreate,
    update: taskFields.partial().extend({
      done: z.boolean().optional(),
      done_at: z.string().nullable().optional(),
      cancelled: z.boolean().optional(),
      archived: z.boolean().optional(),
    }),
  },
  {
    key: "journal",
    path: "/api/v1/journal",
    table: "journal_entries",
    tag: "Journal",
    singular: "journal entry",
    columns: "id,entry_date,body,kind,attachments,share_token,created_at,updated_at",
    order: [
      { column: "entry_date", ascending: false },
      { column: "created_at", ascending: false },
    ],
    filters: { entry_date: "date" },
    row: journalRow,
    create: journalCreate,
    update: z.object({
      body: z.string().max(50_000).optional(),
      entry_date: date.optional(),
      attachments: z.array(attachment).optional(),
    }),
  },
];
