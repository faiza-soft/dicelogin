// Website copy — only what the product really does today.
// PLANS is only a fallback: the pricing page reads the live plans from the backend (/api/public/plans).

export const CONTACT_EMAIL = "support@dicelogin.com";
export const DOWNLOAD_URL = process.env.NEXT_PUBLIC_DOWNLOAD_URL || "";
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "0.1.0";

export type IconName =
  | "layers"
  | "globe"
  | "users"
  | "code"
  | "puzzle"
  | "cookie"
  | "shield"
  | "history"
  | "lock"
  | "folder"
  | "download"
  | "monitor"
  | "shopping"
  | "megaphone"
  | "share"
  | "link"
  | "building";

export type Feature = {
  slug: string;
  icon: IconName;
  title: string;
  /** one line for cards */
  summary: string;
  /** page intro */
  intro: string;
  points: { title: string; text: string }[];
};

export const FEATURES: Feature[] = [
  {
    slug: "browser-profiles",
    icon: "layers",
    title: "Separate browser profiles",
    summary: "Every profile keeps its own cookies, logins, history and settings — nothing leaks between them.",
    intro:
      "A profile is a complete, separate browser. Open ten of them side by side and each one has its own storage, its own sign-ins and its own identity settings.",
    points: [
      { title: "Fully separate storage", text: "Cookies, local storage, cache, history and saved sites stay inside the profile." },
      { title: "Two browser engines", text: "Pick per profile: DiceCore (Chromium) or DiceFox (Firefox)." },
      { title: "User agent and language", text: "Set the user agent, browser language and the WebRTC IP policy for each profile." },
      { title: "Start pages and accounts", text: "Save the sites and accounts a profile opens with, so work starts in one click." },
      { title: "Bring old data in", text: "Import cookies or an existing browser's data into a profile." },
      { title: "Trash and restore", text: "Deleted profiles wait in the trash, so a mistake can be undone." },
    ],
  },
  {
    slug: "proxies",
    icon: "globe",
    title: "A proxy for every profile",
    summary: "HTTP, HTTPS and SOCKS5 proxies with passwords — set per profile or pick from your saved list.",
    intro:
      "Give each profile its own network route. DiceLogin handles proxy passwords for you, so the browser never asks.",
    points: [
      { title: "HTTP, HTTPS, SOCKS5", text: "With or without username and password." },
      { title: "Saved proxy list", text: "Keep your proxies in one place, check them, and assign them to many profiles at once." },
      { title: "Bulk import", text: "Paste a list in the common host:port:user:pass formats." },
      { title: "Check before you use", text: "See whether a proxy answers, and its exit IP, before opening a profile." },
      {
        title: "Time zone and location follow the proxy",
        text: "Each time a profile opens, DiceLogin finds where its proxy is and sets the time zone, location and (if you like) language to match.",
      },
      { title: "WebRTC protection", text: "Stop WebRTC from showing your real IP address next to the proxy." },
      { title: "Encrypted at rest", text: "Proxy passwords are stored encrypted on our servers." },
    ],
  },
  {
    slug: "team",
    icon: "users",
    title: "Team work, safely shared",
    summary: "Invite people, give them roles, and decide exactly which profile groups each person can open.",
    intro:
      "Share profiles with your team without sharing passwords. Everyone signs in with their own account and sees only what you allow.",
    points: [
      { title: "Roles", text: "Owner, Admin, Manager and Member — from full control to opening profiles only." },
      { title: "Group access", text: "Managers and Members only see the profile groups you give them." },
      { title: "One person at a time", text: "An open profile is locked to the person using it, so two people never collide." },
      { title: "Audit log", text: "See who created, opened, changed or deleted what, and when." },
      { title: "Signed-in devices", text: "See every device signed in to your account and sign out the ones you don't recognise." },
      { title: "Many teams, one login", text: "Work in your own account and in teams you've been invited to, and switch in a click." },
    ],
  },
  {
    slug: "organize",
    icon: "folder",
    title: "Groups and tags",
    summary: "Keep hundreds of profiles in order with groups, tags, search and bulk actions.",
    intro: "When you manage many accounts, order matters. Groups and tags keep every profile easy to find.",
    points: [
      { title: "Groups", text: "Put profiles into groups by client, project or platform — and control team access by group." },
      { title: "Tags", text: "Add any number of tags and filter by them." },
      { title: "Search and filters", text: "Find a profile by name, note, group or tag." },
      { title: "Bulk actions", text: "Move, tag, assign proxies to, or delete many profiles at once." },
    ],
  },
  {
    slug: "automation",
    icon: "code",
    title: "Automation with the Local API",
    summary: "Start and stop profiles from your own scripts and drive them with Puppeteer, Playwright or Selenium.",
    intro:
      "The Local API runs on your computer while DiceLogin is open. Your script asks it to start a profile and gets a debugging address to connect to.",
    points: [
      { title: "Works with your tools", text: "Puppeteer, Playwright, Selenium — anything that speaks the Chrome DevTools Protocol." },
      { title: "Local only", text: "Listens on 127.0.0.1 and needs an API key you create in the app." },
      { title: "Simple HTTP", text: "List, start and stop profiles with plain HTTP requests." },
      { title: "Same rules as the app", text: "Team roles and profile locks apply to scripts too." },
      { title: "DiceCore profiles", text: "Automation works with Chromium (DiceCore) profiles today." },
    ],
  },
  {
    slug: "extensions",
    icon: "puzzle",
    title: "Extension center",
    summary: "Add Chrome Web Store or Firefox add-ons once and load them into the profiles you choose.",
    intro: "Upload an extension once, then decide which profile groups get it. DiceLogin loads it every time those profiles open.",
    points: [
      { title: "Chrome and Firefox", text: "Chrome Web Store extensions and signed Firefox add-ons." },
      { title: "By group", text: "Turn an extension on for all profiles or only for selected groups." },
      { title: "Keeps its ID", text: "Extensions keep their original store ID, so their settings and sign-ins work." },
    ],
  },
];

export type UseCase = { slug: string; icon: IconName; title: string; summary: string; intro: string; how: string[] };

export const USE_CASES: UseCase[] = [
  {
    slug: "e-commerce",
    icon: "shopping",
    title: "E-commerce sellers",
    summary: "Run separate seller and buyer accounts on marketplaces, each in its own clean browser.",
    intro: "Keep every store, region and marketplace account in its own profile with its own proxy and sign-ins.",
    how: [
      "One profile per store or region, each with a proxy in that region",
      "Give staff access to the stores they handle — not all of them",
      "Profile locks stop two people from working in the same account at once",
    ],
  },
  {
    slug: "social-media",
    icon: "share",
    title: "Social media teams",
    summary: "Manage client and brand accounts without signing in and out all day.",
    intro: "Every brand account stays signed in inside its own profile. Your team opens the account they need and gets to work.",
    how: [
      "One profile per client account, grouped by client",
      "Managers see only their clients' groups",
      "The audit log shows who opened which account",
    ],
  },
  {
    slug: "ads",
    icon: "megaphone",
    title: "Ad operations",
    summary: "Keep ad accounts, billing logins and dashboards separated and easy to hand over.",
    intro: "Ad accounts often belong to different businesses. Profiles keep their sign-ins and settings apart.",
    how: [
      "Separate profiles for each business's ad and billing accounts",
      "Hand a profile to a colleague without sharing the password",
      "Start profiles from scripts to collect reports automatically",
    ],
  },
  {
    slug: "affiliate",
    icon: "link",
    title: "Affiliate marketers",
    summary: "Test offers and landing pages from different regions and keep each network's account apart.",
    intro: "See your pages the way visitors in other countries see them, and keep each network account in its own profile.",
    how: [
      "A proxy per profile to view pages from another region",
      "Language and user agent set per profile",
      "Groups per network or campaign",
    ],
  },
  {
    slug: "agencies",
    icon: "building",
    title: "Agencies",
    summary: "Give every client a space of their own and control exactly who on your team can open it.",
    intro: "Agencies juggle many clients and many people. DiceLogin keeps both organised.",
    how: [
      "A group per client, with team access by group",
      "Roles for owners, team leads and staff",
      "Signed-in devices and audit log for peace of mind",
    ],
  },
];

export type Plan = {
  id: string;
  name: string;
  monthly: number;
  yearly: number;
  description: string;
  profiles: number;
  /** invited people, not counting the owner */
  members: number;
  /** add-ons inside the plan, in dollars a month: a pack of `profileStep` profiles, one more member (0 = not sold) */
  addons: { profileStep: number; profilePack: number; member: number };
  /** the most it grows to with add-ons, counting what it includes (0 = no limit); past it: a Custom plan */
  max?: { profiles: number; members: number };
  highlight?: boolean;
  features: string[];
  /** paying yearly takes this much off twelve months, add-ons included (30 unless the API says otherwise) */
  yearlyDiscount?: number;
};

export const PLANS: Plan[] = [
  { id: "free", name: "Free", monthly: 0, yearly: 0, description: "Try every feature on a few accounts.", profiles: 5, members: 0, addons: { profileStep: 0, profilePack: 0, member: 0 }, features: ["5 profiles", "Every feature, API and automation included", "Cloud sync (500 MB)", "Email support"] },
  { id: "pro", name: "Pro", monthly: 3, yearly: 25.2, description: "For one person or a pair running a few dozen accounts.", profiles: 10, members: 0, addons: { profileStep: 10, profilePack: 1, member: 2 }, max: { profiles: 100, members: 30 }, features: ["Up to 100 profiles", "Up to 30 team members", "Every feature, API and automation included", "Cloud sync (5 GB)", "Email support"] },
  { id: "business", name: "Business", monthly: 18, yearly: 151.2, description: "Choose the profiles and team you need — the price follows.", profiles: 150, members: 3, addons: { profileStep: 50, profilePack: 1, member: 2 }, max: { profiles: 3000, members: 30 }, highlight: true, features: ["Up to 3,000 profiles", "Up to 30 team members", "Every feature, API and automation included", "Cloud sync (50 GB)", "Priority support"] },
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "What is DiceLogin?",
    a: "A desktop app for Windows, macOS and Linux that runs many separate browser profiles. Each profile has its own cookies, sign-ins, proxy and browser settings, and you can share profiles with your team.",
  },
  {
    q: "Which browsers does it use?",
    a: "Each profile runs either DiceCore (Chromium) or DiceFox (Firefox). You choose per profile.",
  },
  {
    q: "Do I need my own proxies?",
    a: "Yes. DiceLogin works with the HTTP, HTTPS and SOCKS5 proxies you already have. A profile without a proxy uses your normal connection.",
  },
  {
    q: "Can my team use the same profiles?",
    a: "Yes. Invite people by email and give them a role. Managers and Members only see the profile groups you allow, and an open profile is locked to the person using it.",
  },
  {
    q: "Is my data safe?",
    a: "Passwords, cookies and proxy passwords are stored encrypted. Every sign-in is a device you can see and sign out, and the audit log shows what happened in your team.",
  },
  {
    q: "What can't I use DiceLogin for?",
    a: "Anything illegal or harmful — fraud, spam, attacking or deceiving other people or services. See the Acceptable Use Policy. We close accounts that break it.",
  },
];
