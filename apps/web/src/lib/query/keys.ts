/**
 * Query keys, in one place. Keys are hierarchical arrays: invalidating `["tasks"]` refreshes every query that starts with it
 * (the To-do page's full list AND the Home card's subset), so one mutation keeps every screen in sync.
 *
 * Add a key here before using it. Never inline key arrays in components.
 */
export const qk = {
  tasks: {
    all: ["tasks"] as const,
    list: ["tasks", "all"] as const, // every task (To-do page)
    home: (today: string) => ["tasks", "home", today] as const, // open tasks + today's (Home card)
  },
  taskLists: ["task-lists"] as const,
  library: ["library"] as const,
  skills: ["skills"] as const,
  notifications: ["notifications"] as const,
  widgets: { all: ["custom-widgets"] as const, preview: (input: unknown) => ["custom-widgets", "preview", input] as const },
  youdo: { all: ["youdo"] as const, runs: (id: string) => ["youdo", "runs", id] as const },
  notes: { all: ["notes"] as const, home: ["notes", "home"] as const, folders: ["notes", "folders"] as const, trash: ["notes", "trash"] as const }, // home: latest few (Home card)
  // What a chat reply asked the app to show as cards (kept apart from the pages' own caches, which select other columns).
  chatShow: {
    all: ["chat-show"] as const,
    journal: (date: string) => ["chat-show", "journal", date] as const,
    notes: ["chat-show", "notes"] as const,
  },
  journal: {
    all: ["journal"] as const,
    home: (today: string) => ["journal", "home", today] as const, // today's latest entries (Home card)
    week: (today: string) => ["journal", "week", today] as const, // which of the last 7 days have an entry (Home strip)
    day: (date: string) => ["journal", "day", date] as const,
    counts: ["journal", "counts"] as const,
    recentDays: ["journal", "recent-days"] as const, // the days of the last two months with an entry (journal reminder)
    share: (date: string) => ["journal", "day-share", date] as const,
  },
  sharedJournals: {
    all: ["shared-journals"] as const,
    list: ["shared-journals", "list"] as const,
    invites: ["shared-journals", "invites"] as const, // invitations waiting for the signed-in person
    detail: (id: string) => ["shared-journals", "detail", id] as const,
    entries: (id: string) => ["shared-journals", "entries", id] as const,
    day: (id: string, date: string) => ["shared-journals", "day", id, date] as const, // one day's entries
    days: (id: string) => ["shared-journals", "days", id] as const, // the days with writing (counts and previews)
  },
  signedUrls: (bucket: string, paths: string[]) => ["signed-urls", bucket, paths] as const, // expiring links for stored files
  chats: {
    all: ["chats"] as const,
    list: ["chats", "list"] as const,
    recent: ["chats", "recent"] as const, // latest few (Home card)
    folders: ["chats", "folders"] as const,
    messages: (chatId: string) => ["chats", "messages", chatId] as const,
  },
  calendar: { all: ["calendar"] as const, events: ["calendar", "events"] as const },
  health: { all: ["health"] as const, days: (span: number) => ["health", "days", span] as const },
  rss: {
    all: ["rss"] as const,
    feeds: ["rss", "feeds"] as const,
    lists: ["rss", "items"] as const,
    items: (feed: string, filter: string, q: string) => ["rss", "items", feed, filter, q] as const,
    item: (id: string) => ["rss", "item", id] as const,
    refresh: ["rss-refresh"] as const, // outside qk.rss.all on purpose: a data change must not trigger another network refresh
  },
  // Zoho: the connection (account and picked services) and the records a chat card shows (never cached across people: the keys sit under "zoho").
  zoho: { status: ["zoho", "status"] as const, items: (service: string, view: string, q: string) => ["zoho", "items", service, view, q] as const },
  // Google apps (Gmail, Calendar, Drive): which are connected, and the items a chat card shows.
  notion: { status: ["notion", "status"] as const, pages: (q: string) => ["notion", "pages", q] as const },
  composio: {
    status: ["composio", "status"] as const,
    allItems: ["composio", "items"] as const,
    items: (app: string, view: string, q: string) => ["composio", "items", app, view, q] as const,
  },
  aiCatalog: ["ai", "catalog"] as const, // the model picker: ChatGPT and provider connections with their models
  billing: { me: ["billing", "me"] as const, invoices: ["billing", "invoices"] as const }, // the signed-in person's plan, usage and own-key setup
  memory: { preferences: ["memory", "preferences"] as const },
  profile: ["profile"] as const,
  aiProviders: ["ai", "providers"] as const,
} as const;
