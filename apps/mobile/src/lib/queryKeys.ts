/** Query keys in one place (the web keeps its own in apps/web/src/lib/query/keys.ts). */
export const qk = {
  tasks: ["tasks"] as const,
  notes: ["notes"] as const,
  journal: ["journal"] as const,
  libraryChatFiles: ["library", "chat-files"] as const,
  sharedJournals: ["shared-journals"] as const,
  settings: ["settings"] as const,
  health: ["health"] as const,
  calendar: ["calendar"] as const,
  widgets: ["custom-widgets"] as const,
  widgetPreview: (input: unknown) => ["custom-widgets", "preview", input] as const,
  youdo: ["youdo"] as const,
  youdoRuns: (id: string) => ["youdo", "runs", id] as const,
  billing: ["billing"] as const,
  billingInvoices: ["billing", "invoices"] as const,
  zohoItems: (service: string, view: string, q: string) => ["zoho", "items", service, view, q] as const, // a Zoho card in chat
  composioItems: (app: string, view: string, q: string) => ["composio", "items", app, view, q] as const, // a Gmail or Google Calendar card in chat
  rss: {
    all: ["rss"] as const,
    feeds: ["rss", "feeds"] as const,
    lists: ["rss", "items"] as const,
    items: (feed: string, filter: string, q: string) => ["rss", "items", feed, filter, q] as const,
    item: (id: string) => ["rss", "item", id] as const,
    refresh: ["rss-refresh"] as const, // outside qk.rss.all on purpose: a data change must not trigger another network refresh
  },
};
