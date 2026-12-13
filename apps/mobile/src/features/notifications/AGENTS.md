# features/notifications (app)

**Does:** three kinds of notification, all on the phone, plus an inbox.

1. **Messages from the server** (an admin writing to users at `/admin/messages`, a shared-journal invitation, "new in your Reader"): saved in the `notifications` table (the inbox on the Notifications screen, with an unread dot on Home's bell) and, when push is set up, sent to the phone through Firebase.
2. **Reminders the phone plans itself** — to-dos due (8:00 summary), a journal nudge with the streak (21:00), and anything with a set time (a to-do reminder time, an event start) 10 minutes before and on the time, on the high-importance `alerts` channel. `packages/logic/src/reminders.ts` (`planReminders`, tested) decides what and when; `reminders.ts` reads the data and schedules local notifications. They are replanned whenever the app opens or returns to the foreground (at most every 10 minutes), so the text always names real tasks.
3. **Tapping** any of them opens the in-app path it carries (`data.url`). A tap that launches the app (or arrives signed out) is held until the screens are up and someone is signed in, then opened.

**iOS push:** the server sends through Firebase, which only accepts FCM tokens; an iPhone registers an APNs token, so iOS devices are skipped for push (inbox and local reminders still work) until an APNs sender or the Firebase iOS SDK is added.

**Files:** `constants.ts` (channels, hours, lead time, limits) · `prefs.ts` (per-account switches, kept on the phone) · `setup.ts` (foreground look, Android channels, permission) · `push.ts` (register/forget the phone: `POST /api/v1/notifications/devices`, `/devices/remove`) · `reminders.ts` · `useNotificationSync.ts` (mounted once in `app/_layout.tsx`) · `queries.ts` (inbox) · `NotificationsScreen.tsx` (route `app/notifications.tsx`: the inbox only) · `NotificationSettings.tsx` (the switches, shown in **Settings → Notifications**; the Notifications screen links there).

**Asking for permission:** `EnablePrompt.tsx` (mounted in `app/_layout.tsx`) is a sheet shown once per app launch to a signed-in person without notifications on. The last onboarding slide opens the system dialog by itself and keeps a button for it. It asks the system for permission before anyone has signed in and saves the choice on the phone (`notification-device-choice`); an account that has never saved its own switches starts from that choice, so it is on after the first sign-in. People who skipped it can turn it on in Settings.

**Server:** migration `20261110120000_notifications.sql` (RLS: people read, mark read and delete their own; only the server creates), `server/services/notifications` (`notifyUsers` writes the inbox row first, then pushes; `fcm.ts` talks to Firebase HTTP v1 with `FCM_SERVICE_ACCOUNT`), `/api/v1/notifications*`, and the hourly Reader check `/api/cron/reader-news` (called by `.github/workflows/cron-notifications.yml` with `CRON_SECRET`).

**Setting up push (Android):** create a Firebase project, add the Android app `com.setupsworks.naazhi`, then (a) put its `google-services.json` in the repository secret `GOOGLE_SERVICES_JSON_BASE64` (base64), (b) put a service-account key JSON in the web app's `FCM_SERVICE_ACCOUNT`, (c) set `APP_URL` and `CRON_SECRET` secrets for the hourly check. Without them the app builds and runs; messages show in the inbox and reminders still work, push is just off.

**Rules**

- Never put message text in `admin_audit` or logs. Notification `url`s must be in-app paths (the server rejects anything else).
- Turning the master switch off forgets the phone on the server and cancels the planned reminders; signing out does the same.
- Not verified on a physical phone yet: check a push from `/admin/messages`, a reminder, and a tap that opens the right screen.
