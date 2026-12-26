# services/tasks

**Owner:** track B (rules) with track A reviewing. **Phase 2.**

**Responsibilities:** CRUD for tasks and lists; complete/uncomplete; cancel/archive; reschedule; bulk operations; **recurrence** — completing a repeating task creates exactly one next task **atomically and idempotently** (use a transaction or an idempotency key; a double click must not create two).

**Done:** `setTaskDone()` (`tasks.service.ts`, `POST /api/v1/tasks/{id}/complete`) ticks or unticks a to-do in one transaction. Finishing a repeating one creates the next exactly once (`tasks.repeat_of` is unique per person), with its sub-tasks unticked and the month-end day kept (31 Jan, 28 Feb, 31 Mar); unticking takes the next one back if it wasn't touched. Web, phone and chat all use it: never write `done` and insert a next task yourself. Tests: `apps/web/tests/db/tasks.test.ts`.

**Rules**

- Pure date logic (`nextDue`, view membership, grouping) stays in `apps/web/src/features/tasks/lib` (or a shared pure module) with unit tests; the service calls it.
- Emit task events (created/completed/overdue) for notifications and automations through the jobs/events mechanism, not inline.
- `list_id` must belong to the same workspace — the DB policy enforces it, the service should also check for a clear error.
