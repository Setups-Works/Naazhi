# features/home

**Does:** Home (`components/app/HomeView.tsx`): what is on today, one box to add something, and the way back into recent work.

**Layout:** date and greeting, "Edit Home" on the right → `QuickAdd.tsx` → What's new → two columns of cards. Main: `today`, `recent`. Side: `journal`, `health`, `reader`, `insights`. One column on a phone.

**Files**

- `QuickAdd.tsx`: one text box with a To-do / Journal / Ask switch. Drafts are kept as `home:task` and `journal:<today>` (the second is shared with the Journal page).
- `DayCard.tsx`: seven days to pick from, then that day's events, overdue and to-dos in one list. The rules are `packages/logic/src/homeDay.ts`.
- `EditHome.tsx` and `useHomeLayout.ts`: "Edit Home" turns the cards into short rows to drag (or move with ↑ / ↓) and hide. Saved in this browser under `up_home_layout_v3`, not in the database. `DragHandle.tsx` is the grip.
- Shared with the phone app and tested, in `packages/logic/src`: `homeDay.ts`, `homeRecent.ts`, `journalWeek.ts`, `homeLayout.ts`.

**Rules**

- Add a card: put its id in `HOME_COLUMNS`, a name in `EditHome`'s `NAMES`, and the card in `HomeView`. Saved orders pick it up at the end (`cleanOrder`).
- Grips show only while editing. Don't put them back on the cards.
- An empty card is one quiet line with the next step, never a tall empty box.
- A change here is also made in `apps/mobile/src/features/home`.
