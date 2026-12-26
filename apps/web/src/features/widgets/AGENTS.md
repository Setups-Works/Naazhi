# features/widgets (web)

**Does:** Workspace: the person's own widgets, live, and everything to make and change them.

- `WidgetsBoard` — the page. "Create" sends the sentence to chat (`/dashboard/chat?ask=`), where the widget is drafted on a card; without an AI the sentence is read by its plain words into the form.
- `WidgetForm` — every choice, under a live picture in each size. `WidgetDraft` — the picture on a chat card, with "Customise".
- `WidgetCard` — one widget at its real home-screen size. What is shown and what fits comes from `packages/logic/src/customWidgets.ts` (`drawWidget`, `fitWidget`), shared with the phone's board and its home-screen widgets. Change sizes there.
- `queries.ts` — the shared client (`packages/api-client/src/customWidgets.ts`) over `/api/v1/widgets`.

**Server:** `server/services/widgets` (`feed.ts` reads the blocks as the person; `widgets.service.ts` keeps them and turns a sentence into one), `server/services/ai/prompts/widgets.ts`. Nothing a widget shows goes to an AI.

**Rules:** outside content (mail, Zoho, Google events) is only ever drawn as text, and opens only `https://` addresses. A new source needs an entry in `WIDGET_SOURCES`, a case in `rowsOf`, and a word in both prompts.
