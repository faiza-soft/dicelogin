// Comparison pages (/compare/…) and system pages (/antidetect-browser/…).
// Other products' details come from their own websites — keep CHECKED_ON and the sources up to date,
// and never write anything about them that their site doesn't say.
// The other languages are in src/i18n/pages/compare.ts and src/i18n/pages/guide.ts: change them too.

/** The day the other products' pricing pages were read (YYYY-MM-DD) */
export const CHECKED_ON = "2026-12-08";

export type Competitor = {
  slug: string;
  name: string;
  pricingUrl: string;
  /** one line for the hub and the meta description */
  summary: string;
  /** what the comparison table says about them, by row id (see ROWS) */
  facts: Record<RowId, string>;
  /** "… is the better fit if you need <fitIf>" */
  fitIf: string;
  /** where they're the better choice — said plainly */
  theyDoBetter: string[];
  /** where DiceLogin is the better choice */
  weDoBetter: string[];
};

export type RowId = "free" | "entry" | "p300" | "p1000" | "team" | "engines" | "systems" | "automation" | "extras";

export const ROWS: { id: RowId; label: string }[] = [
  { id: "free", label: "Free plan" },
  { id: "entry", label: "Cheapest paid plan" },
  { id: "p300", label: "About 300 profiles" },
  { id: "p1000", label: "1,000 profiles" },
  { id: "team", label: "Team members" },
  { id: "engines", label: "Browser engines" },
  { id: "systems", label: "Desktop systems" },
  { id: "automation", label: "API and automation" },
  { id: "extras", label: "Also offers" },
];

export const COMPETITORS: Competitor[] = [
  {
    slug: "multilogin",
    name: "Multilogin",
    pricingUrl: "https://multilogin.com/pricing/",
    fitIf: "Android cloud phones or proxy traffic bundled with your plan",
    summary: "Multilogin is one of the oldest antidetect browsers, with cloud phones and bundled proxy traffic. DiceLogin costs less and includes a Firefox-based engine.",
    facts: {
      free: "5 profiles, cloud only, no API",
      entry: "$11/month — Pro 10: 10 profiles, 1 team seat",
      p300: "$89/month — Business 300",
      p1000: "$185/month — Business 1,000",
      team: "1–2 seats on Pro plans; unlimited on Business",
      engines: "Chromium-based",
      systems: "Not listed on its pricing page",
      automation: "API from Pro 10 (50–100 requests a minute); Selenium, Puppeteer and Playwright",
      extras: "Android cloud phones, proxy traffic and mobile minutes in paid plans",
    },
    theyDoBetter: [
      "Android cloud phones, for apps that only run on a phone.",
      "Proxy traffic comes with every paid plan, so you can start without a proxy provider.",
      "A long track record — it has been around for years.",
    ],
    weDoBetter: [
      "A lower price at every size: 50 profiles on DiceLogin cost less than 10 on Multilogin.",
      "A Firefox-based engine (DiceFox) as well as a Chromium one, so profiles don't all look like one browser.",
      "Higher API limits: 300 requests a minute per key on Business, where its plans list 50–100.",
      "No-code flows, a recorder, scripts and schedules come with every plan.",
      "Small teams don't need a bigger plan: add a team member for $2 a month.",
    ],
  },
  {
    slug: "gologin",
    name: "GoLogin",
    pricingUrl: "https://gologin.com/pricing/",
    fitIf: "profiles that run in the cloud or from your phone",
    summary: "GoLogin runs profiles on the desktop, on the web and on phones. DiceLogin gives you more profiles and team members for the money, with a Firefox-based engine too.",
    facts: {
      free: "3 profiles, no team members or API",
      entry: "$9/month — Professional, from 10 profiles",
      p300: "$99/month — Business: 300 profiles, 1 member",
      p1000: "$179/month — Enterprise: 1,000 profiles, 1 member",
      team: "1 member on Business and up; more can be added",
      engines: "Not named on its pricing page",
      systems: "Windows, macOS, Linux — plus web, Android and iOS apps",
      automation: "REST API on paid plans (300–1,200 requests a minute); Selenium and Puppeteer",
      extras: "Cloud browsing (profiles run on their servers), mobile apps",
    },
    theyDoBetter: [
      "Profiles can run in the cloud and from a phone, without installing the desktop app.",
      "A small free plan that never ends (3 profiles).",
      "Higher API limits on its biggest plans.",
    ],
    weDoBetter: [
      "Far more for the money: 300 profiles and 3 members for {price} a month, where its Business plan is $99 for 300 profiles and 1 member.",
      "Team members for $2 a month each.",
      "Two engines — DiceCore (Chromium) and DiceFox (Firefox).",
      "No-code flows, a recorder, scripts and schedules on your own computers, in every plan.",
    ],
  },
  {
    slug: "adspower",
    name: "AdsPower",
    pricingUrl: "https://www.adspower.com/pricing",
    fitIf: "ready-made RPA automations or mobile apps",
    summary: "AdsPower is popular with marketers for its RPA robot and window synchronizer. DiceLogin is simpler to price: one plan you size yourself, team members at $2 a month, and the Local API in every plan.",
    facts: {
      free: "2 profiles, no team members, no Local API",
      entry: "Professional, from 10 profiles (price shown by profile count)",
      p300: "Business, priced per profile ($61/month for 200)",
      p1000: "Business, priced per profile",
      team: "$5/month for each member (the super admin is free)",
      engines: "Chromium- and Firefox-based",
      systems: "Windows 10+, macOS 11+, Ubuntu 22.04+",
      automation: "Local API (120–600 requests a minute) with Selenium, Puppeteer and Playwright; RPA robot",
      extras: "Window synchronizer, RPA marketplace, mobile apps",
    },
    theyDoBetter: [
      "An RPA marketplace of ready-made automations.",
      "Mobile apps.",
    ],
    weDoBetter: [
      "Team members cost $2 a month, not $5.",
      "A price that's easy to predict: 300 profiles and 3 team members for {price} a month.",
      "The Local API, cloud API, no-code flows and scripts are in every plan, the free one too.",
    ],
  },
];

export type System = {
  slug: string;
  name: string;
  /** the download page's section for it */
  downloadAnchor: string;
  title: string;
  intro: string;
  points: { title: string; text: string }[];
  faq: { q: string; a: string }[];
};

export const SYSTEMS_SEO: System[] = [
  {
    slug: "windows",
    name: "Windows",
    downloadAnchor: "windows",
    title: "Antidetect browser for Windows",
    intro: "DiceLogin runs on Windows 10 and 11. Every profile opens as its own browser, with its own fingerprint, proxy and cookies — and it can look like a Mac, Linux or phone browser if you need it to.",
    points: [
      { title: "One installer, no other browser", text: "The app downloads its own DiceCore (Chromium) and DiceFox (Firefox) engines and keeps them up to date." },
      { title: "Any system, on one PC", text: "A profile can present itself as Windows, macOS, Linux, Android or iOS. DiceLogin warns you when a choice is easy for sites to see through." },
      { title: "Automation that stays local", text: "Drive profiles with Puppeteer, Playwright or Selenium through the Local API, or build no-code flows in the app." },
    ],
    faq: [
      { q: "Which Windows versions are supported?", a: "Windows 10 and Windows 11, 64-bit." },
      { q: "Do I need Chrome or Firefox installed?", a: "No. DiceLogin downloads its own browser engines the first time you open a profile that needs one." },
      { q: "Can a profile on Windows look like a Mac?", a: "Yes. Choose macOS for the profile and its user agent and Client Hints follow. Some details — like the graphics card — still come from your PC unless extra protection masks them." },
    ],
  },
  {
    slug: "mac",
    name: "macOS",
    downloadAnchor: "mac",
    title: "Antidetect browser for Mac",
    intro: "DiceLogin is a native app for Macs with Apple silicon (M1 and later) and Intel, on macOS 12 Monterey or later. Run many browser profiles side by side, each with its own fingerprint, proxy and cookies.",
    points: [
      { title: "Built for Apple silicon", text: "A separate download for M-series Macs, so the app runs natively, without Rosetta." },
      { title: "Chromium and Firefox profiles", text: "DiceCore and DiceFox engines, downloaded and updated by the app — nothing else to install." },
      { title: "Your whole team, any system", text: "Share profiles with people on Windows or Linux. Cloud sync carries cookies and logins between computers." },
    ],
    faq: [
      { q: "Does DiceLogin work on M1, M2, M3 and M4 Macs?", a: "Yes — download the Apple silicon version. Intel Macs have their own download." },
      { q: "Which macOS versions are supported?", a: "macOS 12 Monterey or later." },
      { q: "Can I open a profile made on Windows on my Mac?", a: "Yes. Profiles live in your DiceLogin account; with cloud sync on, their cookies and data follow them to any computer." },
    ],
  },
  {
    slug: "linux",
    name: "Linux",
    downloadAnchor: "linux",
    title: "Antidetect browser for Linux",
    intro: "Not every antidetect browser runs on Linux. DiceLogin does — as an AppImage for any distribution, or a .deb package for Debian and Ubuntu — with the same features as on Windows and Mac.",
    points: [
      { title: "AppImage or .deb", text: "The AppImage runs on most 64-bit distributions and updates itself; the .deb installs like any Ubuntu package." },
      { title: "Servers and automation", text: "Run headless profiles from scripts with the Local API, or let the cloud API open profiles on a Linux machine." },
      { title: "Profiles that don't look like Linux", text: "Most sites see few Linux users. Give a profile Windows or macOS and DiceLogin matches its user agent and Client Hints." },
    ],
    faq: [
      { q: "Which distributions are supported?", a: "64-bit Ubuntu 22.04, Debian 12, Fedora 39 or similar. The AppImage works on most others." },
      { q: "Can I run profiles without a screen?", a: "Yes. Start profiles headless through the Local API — they keep their user agent, proxy and the rest of their settings." },
      { q: "Is the Linux version missing anything?", a: "No — the app, the engines and automation are the same on all three systems." },
    ],
  },
];
