"use client";
import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { CATEGORIES } from "../../../lib/notes";
import { WRITE_TONES, type Prefs, type WriteTone } from "../../../lib/prefs";
import { SettingsRow, SettingsSection } from "../ui";
import { usePrefsSave } from "../usePrefsSave";

const SELECT = "h-9 rounded-ctl border bg-raised px-3 text-[14px] text-ink outline-none focus-visible:border-line-3";

/** General: how dates and defaults behave, and what Home shows. Rows with the control on the right, like the other pages. */
export default function GeneralPage({ prefs: initial }: { prefs: Prefs }) {
  const { prefs, change, error } = usePrefsSave(initial);
  const [role, setRole] = useState(initial.role);
  const [how, setHow] = useState(initial.chatInstructions);
  return (
    <>
      <SettingsSection title="Preferences">
        <SettingsRow title="Time format" description="How times are shown across the app.">
          <select className={SELECT} aria-label="Time format" value={prefs.timeFormat} onChange={(e) => change({ timeFormat: e.target.value as Prefs["timeFormat"] })}>
            <option value="12h">12-hour (9:46 pm)</option>
            <option value="24h">24-hour (21:46)</option>
          </select>
        </SettingsRow>
        <SettingsRow title="Week starts on" description="Used by calendars and week views.">
          <select className={SELECT} aria-label="Week starts on" value={prefs.weekStart} onChange={(e) => change({ weekStart: e.target.value as Prefs["weekStart"] })}>
            <option value="mon">Monday</option>
            <option value="sun">Sunday</option>
          </select>
        </SettingsRow>
        <SettingsRow title="Default category for new notes" description="Where a new note goes until you pick another.">
          <select className={SELECT} aria-label="Default category for new notes" value={prefs.defaultCategory} onChange={(e) => change({ defaultCategory: e.target.value })}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </SettingsRow>
        <SettingsRow title="Open the To-do page on" description="The view you land on when you open To-do.">
          <select className={SELECT} aria-label="Open the To-do page on" value={prefs.todoView} onChange={(e) => change({ todoView: e.target.value as Prefs["todoView"] })}>
            <option value="today">Today</option>
            <option value="inbox">Inbox</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Home">
        <SettingsRow title="Tips on Home" description="A short tip about something you may not have tried yet, at most one a day.">
          <Switch checked={prefs.homeTips} onCheckedChange={(v) => change({ homeTips: v })} aria-label="Tips on Home" />
        </SettingsRow>
        <SettingsRow title="Announcements on Home" description="News about new features. Notices about your account always show.">
          <Switch checked={prefs.homeAnnouncements} onCheckedChange={(v) => change({ homeAnnouncements: v })} aria-label="Announcements on Home" />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Assistant">
        <SettingsRow title="What you do" description="Optional. Helps Naazhi tell what matters to you.">
          <input
            className={`${SELECT} w-full sm:w-64`}
            aria-label="What you do"
            placeholder="Teacher, founder, student…"
            maxLength={80}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            onBlur={() => role.trim() !== prefs.role && change({ role: role.trim() })}
          />
        </SettingsRow>
        <SettingsRow title="How it writes" description="The tone the assistant uses when it drafts for you.">
          <select className={SELECT} aria-label="How it writes" value={prefs.writeTone} onChange={(e) => change({ writeTone: e.target.value as WriteTone })}>
            <option value="">Default</option>
            {WRITE_TONES.map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </SettingsRow>
        <div className="grid gap-1.5 px-4 py-3.5">
          <label htmlFor="chat-how" className="text-[15px] font-semibold">
            Keep in mind in every chat
          </label>
          <p id="chat-how-d" className="m-0 mb-1 text-[14px] text-ink-2">
            How you want answers, or facts about you. Sent to your AI with each message.
          </p>
          <textarea
            id="chat-how"
            aria-describedby="chat-how-d"
            className="min-h-24 w-full resize-y rounded-ctl border bg-raised p-3 text-[14px] text-ink outline-none focus-visible:border-line-3"
            placeholder="Keep answers short. I work in IST. Call me Nila."
            maxLength={1000}
            value={how}
            onChange={(e) => setHow(e.target.value)}
            onBlur={() => how.trim() !== prefs.chatInstructions && change({ chatInstructions: how.trim() })}
          />
        </div>
      </SettingsSection>

      <SettingsSection title="Privacy">
        <SettingsRow
          title="Share anonymous usage"
          description="Which screens and features are used, and anonymous screen recordings (with all text hidden), so we can improve Naazhi. Never your notes, journal, chats or files."
        >
          <Switch checked={prefs.analytics} onCheckedChange={(v) => change({ analytics: v })} aria-label="Share anonymous usage" />
        </SettingsRow>
      </SettingsSection>
      {error && (
        <p className="form-err" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
