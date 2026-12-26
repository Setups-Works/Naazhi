# services/automation (YouDo)

**Does:** runs what a person set up in Settings → YouDo or from chat. `automation.service.ts` (list, create, change, delete, limits), `run.ts` (one run: gather, optional web step, write, notify, retry or pause), `reads.ts` (what a run may read), `describe.ts` (a sentence → a filled-in form). Times and limits: `packages/logic/src/youdo.ts`; input: `packages/validation/src/youdo.ts`; tables: `automations`, `automation_runs`. Started every 10 minutes by `/api/cron/youdo`, or by "Run now".

**Rules**

- A run reads only what is ticked, and only the owner's items: the job uses the owner connection, so every query takes the user id.
- The web step gets the instruction only, never personal data. Its text is untrusted; links that weren't in its sources and remote pictures are removed.
- A run writes a result and a notification, nothing else. Creating, changing or sending needs a person and a button.
- `claimed_at` is taken before a run, so two cron calls never run the same one at once. More than three hours late is skipped. Repeated failures pause it, with the reason shown.
- Check that it is still switched on, and the plan, when it runs, not only when it was planned. Tests: `apps/web/tests/db/automations.test.ts`.
