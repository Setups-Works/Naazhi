# features/home (app)

**Does:** the Home screen, with the same sections, names and rules as the web Home (`apps/web/src/features/home/AGENTS.md`).

**Files**

- `HomeScreen.tsx`: loads the data and lays out the sections. `HomePanel.tsx` is the card they sit in.
- `QuickAdd.tsx`: one box with a To-do / Journal / Ask switch. "Write today" and "New chat" lower down scroll back up to it.
- `DayCard.tsx`: seven days to pick from, then that day's events, overdue and to-dos in one list.
- `PersonalityInsightsCard.tsx`: closed to the name and one line until tapped.
- `EditHome.tsx` and `useHomeOrder.ts`: move and hide sections; saved per account on the phone. The drag is `components/ui/ReorderableList.tsx`.
- Shared with the web and tested, in `packages/logic/src`: `homeDay.ts`, `homeRecent.ts`, `journalWeek.ts`, `homeLayout.ts`.

**Rules**

- Add a section: its id in `HOME_COLUMNS` (`useHomeOrder.ts`), a name in `EditHome`, and the section in `HomeScreen`. Saved orders pick it up at the end.
- Wide windows (tablets on their side) show two columns; a section moves only within its column.
- Keep room under the last item so the tab bar never covers it.
- Honour "Reduce motion".
- Dragging has not been tried on a physical phone.
