import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faBolt,
  faCodeBranch,
  faHeartPulse,
  faListCheck,
  faTableColumns,
  faWandMagicSparkles,
  faMagnifyingGlass,
  faCircleNodes,
  faNewspaper,
  faBookOpen,
  faPenToSquare,
  faEnvelope,
  faCalendarDays,
  faMicrophone,
  faPlug,
  faRoute,
  faTag,
  faShieldHalved,
  faSeedling,
  faClockRotateLeft,
  faMap,
} from "@fortawesome/free-solid-svg-icons";
import { helpHref } from "./hosts";
/** The public repository. App releases (the Android APK) are published under its Releases. */
export const GITHUB_REPO = "https://github.com/Setups-Works/Naazhi";

/** Naazhi's own social accounts: the footer, the schema.org entity (sameAs) and the Twitter card all read these. */
export const X_HANDLE = "@naazhiapp";
export const X_URL = "https://x.com/naazhiapp";
export const INSTAGRAM_URL = "https://www.instagram.com/naazhi.app/";

/** The Android app's id (apps/mobile/app.json `android.package`) and a scheme its links use (`expo.scheme`). The older of the two on purpose: every installed version answers it, while `naazhi` needs a release after 9.5.0. */
export const ANDROID_PACKAGE = "com.setupsworks.naazhi";
export const ANDROID_APP_SCHEME = "untitled";

/** The Android app's page on Google Play. */
export const GOOGLE_PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

/**
 * An Android intent link: Chrome on Android opens the installed app, or goes to Google Play when it isn't installed. Only for Android
 * browsers; anywhere else it does nothing, so use GOOGLE_PLAY_URL there.
 */
export const ANDROID_OPEN_APP_URL = `intent://#Intent;scheme=${ANDROID_APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(GOOGLE_PLAY_URL)};end`;

export const FEATURES = [
  { href: "/universal-search", t: "Universal Search", d: "Find anything across notes, tasks, mail and meetings." },
  { href: "/context-graph", t: "Context Graph", d: "See how your work connects." },
  { href: "/daily-brief", t: "Daily Brief", d: "Start the day knowing what matters." },
];

export const NAV_LINKS = [
  { href: "/how-it-works", t: "How it works" },
  { href: "/demo", t: "Product demo" },
  { href: "/pricing", t: "Pricing" },
  { href: "/download", t: "Download" },
];

/** Flat list for the mobile menu */
export const MENU: [string, string][] = [
  ["How it works", "/how-it-works"],
  ["Widgets", "/features/widgets"],
  ["YouDo automations", "/features/automations"],
  ["Research and thinking", "/features/ai-research"],
  ["Sub chats", "/features/sub-chats"],
  ["Apps in chat", "/features/apps-in-chat"],
  ["Health", "/features/health"],
  ["Universal Search", "/universal-search"],
  ["Context Graph", "/context-graph"],
  ["Daily Brief", "/daily-brief"],
  ["Product demo", "/demo"],
  ["Pricing", "/pricing"],
  ["Download", "/download"],
  ["Privacy & Security", "/privacy-security"],
  ["Roadmap", "/roadmap"],
  ["Early users", "/early-users"],
  ["Changelog", "/changelog"],
  ["About", "/about"],
];

export const FOOTER_COLS: { title: string; links: [string, string][] }[] = [
  {
    title: "Product",
    links: [
      ["How it works", "/how-it-works"],
      ["Product demo", "/demo"],
      ["Pricing", "/pricing"],
      ["Download", "/download"],
      ["Roadmap", "/roadmap"],
      ["Early users", "/early-users"],
      ["Changelog", "/changelog"],
    ],
  },
  {
    title: "Features",
    links: [
      ["Widgets", "/features/widgets"],
      ["YouDo automations", "/features/automations"],
      ["Research and thinking", "/features/ai-research"],
      ["Sub chats", "/features/sub-chats"],
      ["Apps in chat", "/features/apps-in-chat"],
      ["Universal Search", "/universal-search"],
      ["Context Graph", "/context-graph"],
      ["Daily Brief", "/daily-brief"],
      ["AI on your terms", "/#ai"],
    ],
  },
  {
    title: "Workspace",
    links: [
      ["Notes", "/features/notes"],
      ["Tasks", "/features/tasks"],
      ["Journal", "/features/journal"],
      ["Health", "/features/health"],
      ["A tour of the app", "/#tour"],
      ["Integrations", "/integrations"],
      ["Get the Android app", "/download"],
    ],
  },
  {
    title: "Compare",
    links: [
      ["Naazhi vs Notion", "/compare/notion"],
      ["Naazhi vs Obsidian", "/compare/obsidian"],
    ],
  },
  {
    title: "Trust",
    links: [
      ["Privacy & Security", "/privacy-security"],
      ["Privacy Policy", "/privacy"],
      ["Terms & Conditions", "/terms"],
      ["Refund & Cancellation", "/refund-policy"],
      ["Payments we accept", "/payments"],
      ["Copyright & Licensing", "/copyright-and-licensing"],
      ["Cookies & Storage", "/cookies"],
      ["Accessibility", "/accessibility"],
      ["Report a security issue", "/responsible-disclosure"],
    ],
  },
  {
    title: "Company",
    links: [
      ["About", "/about"],
      ["Team", "/team"],
      ["Help center", helpHref("/")],
      ["Request a feature", "/feature-requests"],
      ["FAQ", "/faq"],
      ["Contact", "/contact"],
      ["Status", "/status"],
    ],
  },
];

export type MegaItem = {
  href: string;
  t: string;
  d: string;
  icon: IconDefinition;
  tone?: string;
  kind?: string;
  tags?: string[];
  /** The app screen shown in the menu's picture column while this item is hovered (a file under /public/mobile). */
  shot?: string;
};

/** The screen the menu's picture column shows before anything is hovered, and for items without a screen of their own. */
export const MEGA_DEFAULT_SHOT = "/mobile/home-2.png";

/** Content of the "Features" mega menu */
export const MEGA: { fresh: MegaItem[]; featured: MegaItem[]; workspace: MegaItem[]; explore: MegaItem[] } = {
  fresh: [
    { href: "/features/widgets", t: "Widgets", d: "Made with a sentence", icon: faTableColumns, shot: "/mobile/widgets.png" },
    { href: "/features/automations", t: "YouDo automations", d: "Ask once, and it runs on time", icon: faBolt, shot: "/mobile/youdo.png" },
    { href: "/features/ai-research", t: "Research", d: "Hard questions, with sources", icon: faWandMagicSparkles, shot: "/mobile/research.png" },
    { href: "/features/sub-chats", t: "Sub chats", d: "Ask on the side, keep your place", icon: faCodeBranch, shot: "/mobile/sub-chat.png" },
    { href: "/features/apps-in-chat", t: "Apps in chat", d: "Google and Zoho, right there", icon: faPlug, shot: "/mobile/apps-in-chat.png" },
    { href: "/features/health", t: "Health", d: "Steps and sleep in two rings", icon: faHeartPulse, shot: "/mobile/health-2.png" },
  ],
  featured: [
    {
      href: "/universal-search",
      t: "Universal Search",
      d: "Find anything from one box",
      icon: faMagnifyingGlass,
      tone: "blue",
      kind: "search",
      tags: ["Notes", "Mail", "Meetings", "Works without AI"],
    },
    {
      href: "/context-graph",
      t: "Context Graph",
      d: "See how your work connects",
      icon: faCircleNodes,
      tone: "violet",
      kind: "graph",
      tags: ["Backlinks", "Atlas", "Context"],
    },
    {
      href: "/daily-brief",
      t: "Daily Brief",
      d: "Start knowing what matters",
      icon: faNewspaper,
      tone: "amber",
      kind: "brief",
      tags: ["Calendar", "Tasks", "AI optional"],
    },
  ],
  workspace: [
    { href: "/features/journal", t: "Journal", d: "A private record of your days", icon: faBookOpen, shot: "/mobile/journal-2.png" },
    { href: "/features/notes", t: "Notes", d: "Think, write and organize", icon: faPenToSquare, shot: "/mobile/notes-2.png" },
    { href: "/features/tasks", t: "Tasks", d: "Plan your day, then do it", icon: faListCheck, shot: "/mobile/todo-2.png" },
    { href: "/#workspace", t: "Email", d: "In chat today, threads next", icon: faEnvelope },
    { href: "/#workspace", t: "Calendar", d: "One view of your time", icon: faCalendarDays, shot: "/mobile/calendar.png" },
    { href: "/#workspace", t: "Meetings", d: "Capture and follow up, on the way", icon: faMicrophone },
    { href: "/integrations", t: "Integrations", d: "Connect the tools you use", icon: faPlug, shot: "/mobile/connect.png" },
  ],
  explore: [
    { href: "/how-it-works", t: "How it works", d: "", icon: faRoute },
    { href: "/pricing", t: "Pricing", d: "", icon: faTag },
    { href: "/privacy-security", t: "Privacy & Security", d: "", icon: faShieldHalved },
    { href: "/roadmap", t: "Roadmap", d: "", icon: faMap },
    { href: "/early-users", t: "Early users", d: "", icon: faSeedling },
    { href: "/changelog", t: "Changelog", d: "", icon: faClockRotateLeft },
  ],
};
