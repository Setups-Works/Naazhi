# apps/web/src/hooks

**Purpose:** React hooks used by **two or more** features: `useAutosave`, `useRecorder` (voice), `useAuthState`, `useRealtimeTable`, `useUpload`, `useMediaQuery`. Feature-specific hooks live in `apps/web/src/features/<name>/hooks`.

**Done:** `useRealtimeInvalidate(table, queryKeys)` — listens to one shared Server-Sent Events stream (`/api/v1/realtime`) and invalidates TanStack Query keys (debounced). The table needs the notify trigger (see the realtime migration).

`useToday()` — today's date that moves on at midnight and when a sleeping tab wakes; use it instead of `useMemo(() => isoDate(), [])` (the app has its own in `apps/mobile/src/lib/useToday.ts`).

**Today (legacy):** `components/app/useAutosave.ts`, `components/app/useRecorder.ts`, `components/auth/useAuthState.ts` — move here when touched.

**Rules:** hooks never import from `apps/web/src/server`; clean up effects; document inputs/outputs in a short JSDoc; don't hide network calls in generic hooks without an obvious name.
