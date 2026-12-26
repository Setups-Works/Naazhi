import {
  faBolt,
  faBookOpen,
  faCalendarDays,
  faCircleCheck,
  faClockRotateLeft,
  faCodeBranch,
  faEnvelope,
  faFileExport,
  faHeartPulse,
  faImage,
  faLink,
  faListCheck,
  faLock,
  faMagnifyingGlass,
  faMicrophone,
  faMobileScreen,
  faPaperclip,
  faPenToSquare,
  faPlug,
  faRotateLeft,
  faShareNodes,
  faTableColumns,
  faUserGroup,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { YOUDO_LIMITS } from "@untitled/logic/youdo";

/*
 * The words and pictures of the feature pages (/features/<slug>). Each claim here restates what the
 * landing content already says about the product (components/site/content.ts, docs/CURRENT_STATE.md); change the product first, then this.
 */

export type Shot = { src: string; alt: string };
export type FeatureSlug = "notes" | "tasks" | "journal" | "widgets" | "automations" | "ai-research" | "sub-chats" | "apps-in-chat" | "health";

export type FeaturePageData = {
  slug: FeatureSlug;
  /** The path of the page. */
  path: `/features/${FeatureSlug}`;
  name: string;
  seo: { title: string; description: string };
  hero: { title: string; quiet: string; lead: string; screens: readonly [string, string, string] };
  /** The "what you get" cards. */
  points: readonly { icon: IconDefinition; t: string; d: string }[];
  /** Two device sections, text beside a picture. */
  showcase: readonly { kicker: string; title: string; quiet: string; lead: string; bullets: readonly string[]; shot: Shot }[];
  /** Keyboard shortcut group to list (see SHORTCUTS), when the feature has one. */
  shortcutGroup?: string;
  faq: readonly (readonly [string, string])[];
  related: readonly FeatureSlug[];
};

export const FEATURE_PAGES: Record<FeatureSlug, FeaturePageData> = {
  notes: {
    slug: "notes",
    path: "/features/notes",
    name: "Notes",
    seo: {
      title: "Notes — Naazhi",
      description:
        "Rich notes with colours, slash commands, voice and attachments, version history, a Trash you can restore from, and an Atlas that shows how your notes connect.",
    },
    hero: {
      title: "Notes that",
      quiet: "keep up with you.",
      lead: "Write with colours and slash commands, dictate instead of typing, and keep the files a note needs inside the note. Every version is kept, and nothing is gone for good until you say so.",
      screens: ["/mobile/notes-2.png", "/mobile/home-2.png", "/mobile/calendar.png"],
    },
    points: [
      { icon: faPenToSquare, t: "Rich notes", d: "Give each note a colour and drag them into the order you want." },
      { icon: faWandMagicSparkles, t: "Slash commands", d: "Type / to format as you write, without reaching for a toolbar." },
      { icon: faMicrophone, t: "Dictate", d: "Speak and watch it turn into text." },
      { icon: faPaperclip, t: "Attachments", d: "Keep the files and images a note needs inside the note." },
      { icon: faClockRotateLeft, t: "Version history", d: "Go back to an earlier version whenever you need to." },
      { icon: faFileExport, t: "Export as Markdown", d: "Your notes are yours to take with you, from Settings." },
    ],
    showcase: [
      {
        kicker: "Write",
        title: "Everything a note needs,",
        quiet: "in the note.",
        lead: "A note is more than text. Colour it, attach to it, speak into it, and find it again from one search box.",
        bullets: [
          "Colours, slash commands, voice and attachments",
          "Pin a note to keep it at the top of your Notes",
          "Search it with ⌘K, together with your tasks, journal and chats",
        ],
        shot: { src: "/mobile/notes-2.png", alt: "The Notes page in the Naazhi app" },
      },
      {
        kicker: "Keep",
        title: "Nothing is lost,",
        quiet: "and it can come back.",
        lead: "Deleted notes wait in a Trash you can restore from, and version history lets you step back to an earlier draft.",
        bullets: [
          "A Trash you can restore from",
          "Version history for every note",
          "An Atlas that maps how your notes connect",
          "Bring an Obsidian vault in, and export as Markdown",
        ],
        shot: { src: "/mobile/home-2.png", alt: "Recent notes on Home in the Naazhi app" },
      },
    ],
    faq: [
      [
        "Can I get an older version of a note back?",
        "Yes. Version history lets you go back to an earlier version whenever you need to, and deleted notes wait in a Trash you can restore from.",
      ],
      [
        "Can I bring my existing notes in, and take them out again?",
        "Yes. Bring an Obsidian vault in as notes (folders stay folders, and duplicates are skipped), and export your notes as Markdown from Settings. Importing from Notion is planned.",
      ],
      ["Can I write notes by voice?", "Yes. Dictate a note and watch it turn into text, instead of typing."],
      ["What is the Atlas?", "A map of how your notes connect, so you can see what a note links to and what links back to it."],
    ],
    related: ["tasks", "journal"],
  },

  tasks: {
    slug: "tasks",
    path: "/features/tasks",
    name: "Tasks",
    seo: {
      title: "Tasks — Naazhi",
      description:
        "Lists, priorities and repeats, in a list, board or calendar view, with keyboard shortcuts for everything. Plan your day, then do it.",
    },
    hero: {
      title: "Plan your day.",
      quiet: "Then do it.",
      lead: "Sort work into lists, set a priority from urgent to low, and repeat what repeats. See it as a list, a board or a calendar, whichever suits the day.",
      screens: ["/mobile/calendar.png", "/mobile/todo-2.png", "/mobile/home-2.png"],
    },
    points: [
      { icon: faListCheck, t: "Lists and priorities", d: "Sort work into lists and set priority from urgent to low." },
      { icon: faClockRotateLeft, t: "Repeats", d: "Daily, weekly or on the 2nd Wednesday. Finish one and the next appears." },
      { icon: faTableColumns, t: "Three ways to look", d: "List, board or calendar, whichever suits the day." },
      { icon: faMagnifyingGlass, t: "Keyboard first", d: "Q to add, G then T for today, 1 to 4 for priority." },
    ],
    showcase: [
      {
        kicker: "Today",
        title: "Add it in a second,",
        quiet: "tick it off in one more.",
        lead: "Quick add sits at the top of Today, so a task takes one line. Tick it off when it is done.",
        bullets: ["Quick add on Today", "Inbox, Today, Upcoming and Overdue", "Priorities from urgent to low"],
        shot: { src: "/mobile/todo-2.png", alt: "The To-do page in the Naazhi app" },
      },
      {
        kicker: "Calendar",
        title: "Your tasks,",
        quiet: "laid over your month.",
        lead: "Tasks with a due date appear beside your events on the calendar. Switch them off any time.",
        bullets: ["Month, week, day and agenda views", "Tasks beside your events", "A dot marks the days with something due"],
        shot: { src: "/mobile/calendar.png", alt: "The Calendar page in the Naazhi app" },
      },
    ],
    shortcutGroup: "Tasks",
    faq: [
      ["What can repeat, and how?", "Daily, weekly or on the 2nd Wednesday, for example. When you finish one, the next appears."],
      [
        "Can I see my tasks on a calendar?",
        "Yes. Tasks with a due date appear beside your events on the calendar, and you can toggle them off any time.",
      ],
      [
        "Are there keyboard shortcuts?",
        "Yes. Q adds a task, G then T goes to Today, 1 to 4 set the priority and E edits the focused task.",
      ],
      [
        "Does search find my tasks?",
        "Yes. Universal search looks across your tasks, notes, journal and chats from one box. Press ⌘K anywhere.",
      ],
    ],
    related: ["notes", "journal"],
  },

  journal: {
    slug: "journal",
    path: "/features/journal",
    name: "Journal",
    seo: {
      title: "Journal — Naazhi",
      description:
        "A private journal with many entries a day, voice and attachments, browsing by calendar, and shared journals you write together with people you invite.",
    },
    hero: {
      title: "A journal that’s",
      quiet: "only yours.",
      lead: "Write as often as you think of something, by typing or by voice, and keep photos and files with the entry. It is private to you. When you want company, start a shared journal.",
      screens: ["/mobile/journal-2.png", "/mobile/collab-phone.png", "/mobile/home-2.png"],
    },
    points: [
      { icon: faBookOpen, t: "Many entries a day", d: "Write as often as you think of something." },
      { icon: faLock, t: "Private to you", d: "Your journal is kept apart from the rest of the workspace." },
      { icon: faMicrophone, t: "Voice and attachments", d: "Dictate an entry or attach a photo or file." },
      { icon: faCalendarDays, t: "Browse by calendar", d: "Jump to any day and see what you wrote." },
      { icon: faUserGroup, t: "Write together", d: "Start a shared journal and write in it with the people you invite." },
      { icon: faShareNodes, t: "Editor or viewer", d: "Choose who can write and who can only read. The owner can change it at any time." },
    ],
    showcase: [
      {
        kicker: "Personal",
        title: "Write it down,",
        quiet: "as often as you like.",
        lead: "Each entry is stamped with its time, so a day can hold as many as you want. Dictate one, or attach a photo.",
        bullets: ["Many entries a day", "Voice and attachments", "Browse by calendar"],
        shot: { src: "/mobile/journal-2.png", alt: "The Journal page in the Naazhi app" },
      },
      {
        kicker: "Shared",
        title: "A journal you write",
        quiet: "together.",
        lead: "Start a shared journal for a trip, a project or a family. People join only after they accept, and your personal journal stays private to you.",
        bullets: ["Invite by username or email", "Editor or viewer, changeable any time", "Photos and files, and who wrote what"],
        shot: { src: "/mobile/collab-phone.png", alt: "Shared journals in the Naazhi app" },
      },
    ],
    faq: [
      ["Is my journal private?", "Yes. Journal entries are private to their author, kept apart from the rest of the workspace."],
      [
        "Can I write a journal with someone else?",
        "Yes. Start a shared journal and invite people by username or email. Each person can be an editor or a viewer, and they join only after they accept. Your personal journal stays private to you.",
      ],
      ["Can I add photos and voice?", "Yes. Dictate an entry, or attach a photo or file to it."],
      ["Can I find an old entry?", "Yes. Browse by calendar to jump to any day, or search across your journal with ⌘K."],
    ],
    related: ["notes", "tasks"],
  },

  widgets: {
    slug: "widgets",
    path: "/features/widgets",
    name: "Widgets",
    seo: {
      title: "Custom home screen widgets made with AI — Naazhi",
      description:
        "Make a custom home screen widget by describing it. Show meetings, to-dos, notes, journal or health, tick tasks on the widget, and change size and colour.",
    },
    hero: {
      title: "Say it once,",
      quiet: "see it all day.",
      lead: "Type “my next 2 meetings” and Naazhi makes the widget. Keep it in Workspace, put it on your phone’s home screen, and tick things off without opening the app.",
      screens: ["/mobile/widgets-make.png", "/mobile/widgets.png", "/mobile/health-2.png"],
    },
    points: [
      { icon: faWandMagicSparkles, t: "Made from a sentence", d: "Describe what you want to see, in Workspace or in chat. Or pick the parts by hand." },
      { icon: faCircleCheck, t: "Use it where it is", d: "Tick a to-do, move it to tomorrow, or turn the page, right on the widget." },
      { icon: faTableColumns, t: "Up to three parts", d: "Put meetings, to-dos and a note on one widget, in the order you like." },
      { icon: faMobileScreen, t: "Three sizes", d: "Small, medium and large, each laid out to fit what it shows." },
      { icon: faPlug, t: "Google and Zoho too", d: "Show Google Calendar, Gmail or Zoho once you connect them." },
      { icon: faClockRotateLeft, t: "Moves on by itself", d: "When a meeting ends or a new day starts, the widget shows what is next." },
    ],
    showcase: [
      {
        kicker: "Make",
        title: "Describe it,",
        quiet: "then make it yours.",
        lead: "You see a preview with your own data before anything is saved. Change the parts, how many lines, the title, the size and the colour.",
        bullets: ["Calendar, to-dos, notes, journal, chats and health", "A countdown, your own words, or buttons", "Change it any time, or ask chat to"],
        shot: { src: "/mobile/widgets-make.png", alt: "Making a widget from a sentence in the Naazhi app" },
      },
      {
        kicker: "Use",
        title: "Get it done",
        quiet: "from the home screen.",
        lead: "Tick a to-do and it is done in your account too. If a list is longer than the widget, turn the page.",
        bullets: ["Tick and undo", "Move a to-do to tomorrow", "Light and dark, like your phone"],
        shot: { src: "/mobile/widgets.png", alt: "Naazhi widgets on a phone’s home screen" },
      },
    ],
    faq: [
      ["How do I make a custom widget for my home screen?", "Open Workspace in Naazhi, type what you want to see, such as “my next 2 meetings”, and check the preview. Save it, then add the Naazhi “My widget” to your home screen and choose the one you made."],
      ["Can I tick off a to-do on the widget?", "Yes. Tick it, undo it or move it to tomorrow without opening the app. On Android it is saved right away. On iPhone it is saved the next time the app opens or refreshes in the background."],
      ["Do the widgets work on Android and iPhone?", "They are made for both. The Android app is on Google Play; the iPhone and iPad app is coming soon. On the web, Mac and Windows the same widgets live in Workspace."],
      ["Can I type on a widget?", "No. Android and iPhone do not allow typing inside a widget, so the Write widget opens the app at the right place instead."],
      ["Can a widget show Google Calendar?", "Yes. Connect Google Calendar and choose it for the widget, on its own or together with your Naazhi calendar."],
    ],
    related: ["tasks", "health"],
  },

  automations: {
    slug: "automations",
    path: "/features/automations",
    name: "YouDo automations",
    seo: {
      title: "YouDo: AI automations in plain words — Naazhi",
      description:
        "Ask once and YouDo does it on time: a morning brief, a weekly review, or a note when a matching email arrives. No rules to build, and you choose what it can read.",
    },
    hero: {
      title: "Ask once.",
      quiet: "It runs on time.",
      lead: "Tell YouDo what you want and when, like “every weekday at 8, tell me what’s on today”. The answer is waiting in your chat, or saved as a note.",
      screens: ["/mobile/home-2.png", "/mobile/youdo.png", "/mobile/chat-2.png"],
    },
    points: [
      { icon: faWandMagicSparkles, t: "Written in plain words", d: "Describe the job in a sentence. There are no rules or blocks to join up." },
      { icon: faClockRotateLeft, t: "At a set time", d: "Every day, every weekday, every week or every month, at the time you pick." },
      { icon: faEnvelope, t: "When an email arrives", d: "Start it when an email matches your words, once Gmail is connected." },
      { icon: faLock, t: "Reads only what you tick", d: "Choose to-dos, journal, notes, Reader, health, calendar, inbox or the web for each one." },
      { icon: faBookOpen, t: "In chat or as a note", d: "Get the result in a chat you can reply to, or keep it as a note." },
      { icon: faListCheck, t: "See every run", d: "Look at what ran, when, and what it used. It pauses itself if it keeps failing." },
    ],
    showcase: [
      {
        kicker: "Set up",
        title: "A sentence is",
        quiet: "all it takes.",
        lead: "Write the request in Settings or ask for it in chat. Check the draft, change the time or what it may read, and switch it on.",
        bullets: ["A morning brief before work", "A review of your week every Friday", "A heads-up when an invoice email arrives"],
        shot: { src: "/mobile/youdo.png", alt: "YouDo automations in the Naazhi app" },
      },
      {
        kicker: "Stay in charge",
        title: "It reads and reports.",
        quiet: "You decide.",
        lead: "YouDo doesn’t send, change or delete anything. It writes you an answer, and you can pause or delete it at any time.",
        bullets: ["Only the sources you ticked", "Run it now to try it", "Pause, change or delete it any time"],
        shot: { src: "/mobile/chat-2.png", alt: "An answer in the Naazhi chat" },
      },
    ],
    faq: [
      ["What can I automate with YouDo?", "Anything you would ask chat for again and again: a morning brief, a weekly review, news from the sites you follow, or a summary when a matching email arrives."],
      ["Do I need to know how to build automations?", "No. Write what you want in a sentence. Naazhi fills in the schedule and what it needs to read, and you check it before it starts."],
      ["Can YouDo send emails or delete things?", "No. It reads what you ticked and writes you an answer. It doesn’t send, change or delete anything in your account."],
      ["How many automations can I have?", `Up to ${YOUDO_LIMITS.running} can be switched on at once, with up to ${YOUDO_LIMITS.runsPerMonth} runs a month.`],
      ["Which emails can start one?", "Unread emails whose sender or subject matches the words you give it. This needs Gmail to be connected."],
    ],
    related: ["ai-research", "apps-in-chat"],
  },

  "ai-research": {
    slug: "ai-research",
    path: "/features/ai-research",
    name: "Research and thinking",
    seo: {
      title: "AI chat with web search and research — Naazhi",
      description:
        "Pick Quick, Think longer or Research for each question. Naazhi searches the web, reads several pages, and shows the sources behind the answer.",
    },
    hero: {
      title: "It thinks",
      quiet: "before it answers.",
      lead: "Quick for everyday questions, Think longer for harder ones, or Research to read several pages and write a report. The sources are always a tap away.",
      screens: ["/mobile/chat-2.png", "/mobile/research.png", "/mobile/sub-chat.png"],
    },
    points: [
      { icon: faBolt, t: "Quick", d: "Fast answers for everyday questions." },
      { icon: faWandMagicSparkles, t: "Think longer", d: "Works through a harder question before it writes." },
      { icon: faMagnifyingGlass, t: "Research", d: "Reads several pages and writes a report, for one message at a time." },
      { icon: faLink, t: "Sources you can check", d: "Small round icons under the answer. Point at or tap one to see the page." },
      { icon: faImage, t: "Reads your photos", d: "Add a picture of a receipt, a whiteboard or a page of notes and ask about it." },
      { icon: faRotateLeft, t: "Change your mind", d: "Stop an answer, try it again, or edit your question." },
    ],
    showcase: [
      {
        kicker: "Think",
        title: "More time for",
        quiet: "harder questions.",
        lead: "Choose how much work goes into an answer, right beside the message box. You see that it is thinking while you wait.",
        bullets: ["Three modes, one tap away", "A clear sign that it is working", "Research goes back to Quick after one message"],
        shot: { src: "/mobile/research.png", alt: "Naazhi thinking about a question in chat" },
      },
      {
        kicker: "Check",
        title: "Answers with",
        quiet: "their sources.",
        lead: "When Naazhi looks something up, the pages it used sit under the answer, so you can read them yourself.",
        bullets: ["Web search when a question needs it", "The site’s name, title and link", "Save an answer as a note"],
        shot: { src: "/mobile/chat-2.png", alt: "The Naazhi chat" },
      },
    ],
    faq: [
      ["What is the difference between Think longer and Research?", "Think longer spends more time reasoning about your question. Research searches the web, reads several pages and writes a longer report with its sources, so it takes longer and uses more of your plan."],
      ["Does Naazhi show where an answer came from?", "Yes. When it searches the web, the pages it used are listed under the answer as small icons you can open. AI can still be wrong, so check what matters."],
      ["Can I ask about a photo?", "Yes. Add a picture to your message and ask about it, for example what a receipt adds up to."],
      ["Can I choose the AI model?", "Yes. Pick the model for each chat, add your own key, or switch AI off."],
    ],
    related: ["sub-chats", "automations"],
  },

  "sub-chats": {
    slug: "sub-chats",
    path: "/features/sub-chats",
    name: "Sub chats",
    seo: {
      title: "Sub chats: branch an AI conversation — Naazhi",
      description:
        "Start a sub chat from any answer to follow one point. It knows what was said so far, and your main AI conversation stays short, clean and on topic.",
    },
    hero: {
      title: "Ask on the side.",
      quiet: "Keep your place.",
      lead: "An answer raises another question? Branch off from it. The sub chat knows the conversation so far, and the main chat stays as it was.",
      screens: ["/mobile/chat-2.png", "/mobile/sub-chat.png", "/mobile/research.png"],
    },
    points: [
      { icon: faCodeBranch, t: "From any answer", d: "One tap under an answer starts a sub chat at that point." },
      { icon: faBookOpen, t: "It knows the story", d: "The sub chat starts with what was said up to there, so you don’t repeat yourself." },
      { icon: faListCheck, t: "Easy to find again", d: "Sub chats sit under their main chat, and link back to it." },
      { icon: faMobileScreen, t: "On every device", d: "Start one on your phone and carry on with it on the web." },
    ],
    showcase: [
      {
        kicker: "Branch",
        title: "Follow one point",
        quiet: "without losing the rest.",
        lead: "Ask for a simpler explanation, a different option or a deeper look. The main thread doesn’t fill up with detours.",
        bullets: ["Starts at the answer you picked", "As many as you need", "The main chat doesn’t change"],
        shot: { src: "/mobile/sub-chat.png", alt: "A sub chat in the Naazhi app" },
      },
      {
        kicker: "Return",
        title: "Go back",
        quiet: "in one tap.",
        lead: "Each sub chat shows which chat it came from, so you can jump back and carry on.",
        bullets: ["A link back to the main chat", "Listed together", "Rename, pin or delete it like any chat"],
        shot: { src: "/mobile/chat-2.png", alt: "The main chat in the Naazhi app" },
      },
    ],
    faq: [
      ["What is a sub chat?", "A separate conversation that starts from one answer in a chat. It knows what was said up to that answer, and what you say in it doesn’t change the main chat."],
      ["Why branch an AI conversation?", "Long chats wander. A side question in its own chat keeps the main one short and on topic, so its later answers stay focused too."],
      ["Does the main chat see the sub chat?", "No. The sub chat starts with a copy of the conversation so far, and after that the two are separate."],
      ["Do sub chats work on the phone?", "Yes. They work in the web app, the Mac and Windows apps and the phone app."],
    ],
    related: ["ai-research", "apps-in-chat"],
  },

  "apps-in-chat": {
    slug: "apps-in-chat",
    path: "/features/apps-in-chat",
    name: "Apps in chat",
    seo: {
      title: "Use Gmail, Google Calendar and Zoho in chat — Naazhi",
      description:
        "Connect Google and Zoho next to the message box and ask about email, meetings, files, invoices or deals. Naazhi asks you before it sends or changes anything.",
    },
    hero: {
      title: "Your apps,",
      quiet: "beside the message box.",
      lead: "One button lists every Google and Zoho tool. Tick the ones to use in this message, or add another without leaving the chat.",
      screens: ["/mobile/chat-2.png", "/mobile/apps-in-chat.png", "/mobile/connect.png"],
    },
    points: [
      { icon: faPlug, t: "All in one list", d: "Gmail, Google Calendar and Drive, and Zoho apps such as Mail, CRM, Books and Desk." },
      { icon: faCircleCheck, t: "Pick per message", d: "Tick a tool to use it for this question, and leave the rest out." },
      { icon: faLock, t: "You sign in with them", d: "Connecting happens on Google’s or Zoho’s own page. Naazhi never sees your password." },
      { icon: faPenToSquare, t: "You approve changes", d: "Before anything is sent or changed, you see it and say yes." },
    ],
    showcase: [
      {
        kicker: "Ask",
        title: "One question,",
        quiet: "across your tools.",
        lead: "Ask what is on today, which invoices are overdue or what a client last wrote. The answer comes from the tools you ticked.",
        bullets: ["“Summarise today’s unread email”", "“Which invoices are overdue?”", "“When am I free on Thursday?”"],
        shot: { src: "/mobile/apps-in-chat.png", alt: "Choosing Google and Zoho tools in the Naazhi chat" },
      },
      {
        kicker: "Act",
        title: "Drafted for you,",
        quiet: "sent by you.",
        lead: "Ask for an email and it opens as a form. Change the people, the subject or the words, then decide.",
        bullets: ["Edit a draft before it goes anywhere", "Nothing is sent without your yes", "Disconnect a tool any time"],
        shot: { src: "/mobile/connect.png", alt: "Connected apps in the Naazhi app" },
      },
    ],
    faq: [
      ["Which apps can I use in chat?", "Gmail, Google Calendar and Google Drive, and Zoho apps such as Mail, Calendar, CRM, Books and Desk. The integrations page has the full list."],
      ["Can the AI send an email by itself?", "No. It writes a draft that you can edit, and nothing is sent until you confirm it."],
      ["Does Naazhi see my Google or Zoho password?", "No. You sign in on Google’s or Zoho’s own page and choose what to allow. You can disconnect at any time."],
      ["Do I have to use every connected app in every chat?", "No. Tick only the ones you want for a message."],
    ],
    related: ["automations", "ai-research"],
  },

  health: {
    slug: "health",
    path: "/features/health",
    name: "Health",
    seo: {
      title: "Steps, sleep and heart rate in one view — Naazhi",
      description:
        "See steps, sleep and heart rate from Health Connect or Apple Health as simple rings, compare each day with your usual, and ask the AI about your week.",
    },
    hero: {
      title: "Your day,",
      quiet: "in two rings.",
      lead: "Steps and sleep against your goals, your week at a glance, and a plain sentence about how today compares with your usual.",
      screens: ["/mobile/widgets.png", "/mobile/health-2.png", "/mobile/journal-2.png"],
    },
    points: [
      { icon: faHeartPulse, t: "Six figures", d: "Steps, sleep, distance, active energy, heart rate and resting heart rate." },
      { icon: faClockRotateLeft, t: "Compared with your usual", d: "Each figure is set against your own last seven days, not other people’s." },
      { icon: faCalendarDays, t: "A week to tap through", d: "Small rings for each day. Tap one to see it, or jump to any day in the calendar." },
      { icon: faTableColumns, t: "On the web too", d: "Your phone sends daily totals, so the same page is there on your computer." },
      { icon: faWandMagicSparkles, t: "Ask about it", d: "Ask how you slept this week, or save a summary to your journal." },
      { icon: faLock, t: "Your choice", d: "Nothing is read until you allow it, and you can switch syncing off on each phone." },
    ],
    showcase: [
      {
        kicker: "Today",
        title: "Read it",
        quiet: "in a second.",
        lead: "The outer ring is steps, the inner one is sleep. Below, every figure shows its last seven days.",
        bullets: ["Goals for steps and sleep", "How it compares with your usual", "Averages, best and lowest for each figure"],
        shot: { src: "/mobile/health-2.png", alt: "The Health page in the Naazhi app" },
      },
      {
        kicker: "Around the app",
        title: "Next to",
        quiet: "the rest of your day.",
        lead: "Steps and sleep are on Home and on a home screen widget, and you can write about them in your journal.",
        bullets: ["A Health widget in three sizes", "A card on Home", "A journal entry from your numbers, once you approve it"],
        shot: { src: "/mobile/widgets.png", alt: "Naazhi widgets on a phone’s home screen" },
      },
    ],
    faq: [
      ["Where does the health data come from?", "From Health Connect on Android or Apple Health on iPhone, once you allow it in the Naazhi app. The Android app is on Google Play; the iPhone app is coming soon."],
      ["What is stored?", "Daily totals only, such as the day’s steps and minutes of sleep. Single readings stay on your phone."],
      ["Is my health data used by the AI?", "When you use the AI chat, your daily totals go to the AI provider so it can answer questions about them. You can stop syncing at any time in the phone app."],
      ["Is this medical advice?", "No. Naazhi shows your own numbers and how they change. For anything about your health, talk to a doctor."],
    ],
    related: ["widgets", "journal"],
  },
};

export const FEATURE_ORDER: readonly FeatureSlug[] = ["notes", "tasks", "journal", "widgets", "automations", "ai-research", "sub-chats", "apps-in-chat", "health"];

/** A short line for each page, used by the "related" cards and the menus. */
export const FEATURE_BLURB: Record<FeatureSlug, { icon: IconDefinition; d: string }> = {
  notes: { icon: faPenToSquare, d: "Think, write and organize." },
  tasks: { icon: faListCheck, d: "Plan your day, then do it." },
  journal: { icon: faBookOpen, d: "A private record of your days." },
  widgets: { icon: faTableColumns, d: "Made with a sentence, used on your home screen." },
  automations: { icon: faBolt, d: "Ask once, and it runs on time." },
  "ai-research": { icon: faMagnifyingGlass, d: "Think longer, search the web, check the sources." },
  "sub-chats": { icon: faCodeBranch, d: "Ask on the side, keep your place." },
  "apps-in-chat": { icon: faPlug, d: "Google and Zoho beside the message box." },
  health: { icon: faHeartPulse, d: "Steps and sleep in two rings." },
};
