# UI Review & DiceLogin Redesign Plan

> **তারিখ:** 2026-11-29 · **Audience:** Product owner, designer, frontend developer
> **Input:** MoreLogin, Dolphin{anty}, AdsPower, GoLogin, Kameleo-র dashboard ও "new profile" স্ক্রিনশট (১৩টা)
> **সম্পর্কিত:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (token ও component নিয়ম), [../PROJECT_PLAN.md](../PROJECT_PLAN.md) (feature/roadmap)

---

## 1. Competitor review

### 1.1 প্রতিটা product

| Product | ভালো দিক | দুর্বল দিক |
|---|---|---|
| **MoreLogin** (light, blue) | পরিষ্কার light UI; "Quick create / Advanced create / Bulk import" tab; segmented button (Chrome/Firefox, OS); plan usage card (Profiles 1/2, Members) sidebar-এর নিচে | Sidebar-এ ১৬টা item — ঘন; বড় promo banner টেবিলের উপরে জায়গা খায়; একই নীল রঙের অনেক শেড |
| **Dolphin{anty}** (light, blue + purple) | Create modal-এ ডানে **Summary** panel (UA, WebGL, CPU, RAM); Profile type preset chip; cookie drag-and-drop zone; empty state ("No profiles yet") | Icon-only sidebar — নতুন user বোঝে না; promo/2FA/Black Friday — ৩টা banner একসাথে; footer status bar ঘন |
| **AdsPower** (dark, blue) | Toolbar-এ bulk action (Open, Sync, Close, Export, Move, Share); table-এ Group/IP/Last opened/Platform কলাম; sidebar section (Automation, Team) | Toolbar-এ ১০+ button — চাপ বেশি; দুটো sticky warning bar; অনেক রঙিন badge |
| **GoLogin** (dark, green) | ডানে সবসময় দৃশ্যমান **Profile Summary**; tab-ভিত্তিক create (Overview, Proxy, Timezone, Extensions, Bookmarks, Geolocation, Advanced); proxy column-এ দেশের flag; Run button row-এ | ছোট font, কম contrast; trial bar সবসময় উপরে; summary panel অনেক লম্বা ও ঘন |
| **Kameleo** (light, green) | সবচেয়ে শান্ত UI — কম রং, বড় spacing; label-left / control-right form; Save ও Save & Start আলাদা; Overview panel section-ভাগ করা | Brand-green title bar ভারী; table-এ কম তথ্য; sidebar-এ লেখা ও icon দুদিকে ছড়ানো |

### 1.2 সাধারণ UX pattern (industry convention — সবাই ব্যবহার করে)

1. বাঁয়ে sidebar navigation + উপরে বড় primary CTA ("New profile")।
2. Profile list = table: checkbox, নাম, proxy, platform/notes, status, row-এ Start/Open button।
3. Create profile = বাঁয়ে form (section বা tab), ডানে live **summary** panel।
4. Segmented control দিয়ে browser / OS / proxy mode বাছাই।
5. Search + filter + refresh + bulk action toolbar।
6. Plan / quota indicator।
7. Light ও dark theme।

এগুলো **সাধারণ UI convention** — কোনো একটা কোম্পানির নিজস্ব নয়, তাই আমরাও ব্যবহার করতে পারি।

### 1.3 সবার সাধারণ সমস্যা (আমরা এড়াব)

| সমস্যা | DiceLogin-এর সিদ্ধান্ত |
|---|---|
| একাধিক promo/upsell banner কাজের জায়গা দখল করে | Banner নেই; শুধু সত্যিকারের সতর্কতা (plan expiry, proxy fail) inline |
| Toolbar-এ অনেক button | মূল action দৃশ্যমান, বাকি selection bar-এ (row select করলে আসে) |
| অকেজো বা "coming soon" feature ক্লিকযোগ্য | যা কাজ করে না সেটা disabled + "Soon" badge, অথবা লুকানো |
| অনেক রঙ ও badge | Neutral zinc + একটাই accent (brand red), status-এ success/warning |
| ছোট font / কম contrast (dark theme) | Body 14px, token-এ যাচাই করা contrast |

---

## 2. Copyright / trade dress নিয়ম

> আমি আইনজীবী নই — এটা engineering guideline; বাণিজ্যিক release-এর আগে আইনি পরামর্শ নিন।

**ব্যবহার করা যায়:** সাধারণ UI pattern (sidebar, table, summary panel, segmented control, tabs), সাধারণ শব্দ ("Profiles", "Proxy", "New profile"), open-source icon (lucide, react-icons-এর generic icon)।

**ব্যবহার করা যাবে না (আমরা করিনি):**

| বিষয় | আমাদের অবস্থা |
|---|---|
| অন্যের নাম, logo, wordmark (AdsPower, SunBrowser/FlowerBrowser নাম সহ) | AdsPower logo/image সরানো ✅ · UI-তে SunBrowser/FlowerBrowser → **Chromium / Firefox** ✅ (ভেতরের store value `SunBrowser`/`FlowerBrowser` এখনো — refactor-এ বদলানো হবে) |
| তাদের screenshot, illustration, marketing image | সরানো ✅ (পুরনো login image ছিল AdsPower UI screenshot) |
| হুবহু layout + রং + লেখা মিলিয়ে "দেখতে একই রকম" (trade dress) | নিজস্ব brand red + neutral; নিজস্ব layout সিদ্ধান্ত (§3) ✅ |
| তাদের হুবহু copy text / tooltip | নিজস্ব লেখা ✅ · কিছু পুরনো tooltip টেক্সট FingerprintSection-এ পুনর্লিখন বাকি (§5) |
| তাদের ছবি/icon ফাইল কপি | নিজস্ব logo ✅; OS/browser icon open-source |

---

## 3. DiceLogin-এর নিজস্ব design সিদ্ধান্ত

| Area | Competitor-দের অবস্থা | DiceLogin |
|---|---|---|
| Brand | নীল (MoreLogin, Dolphin, AdsPower), সবুজ (GoLogin, Kameleo) | **লাল + neutral zinc** — এই category-তে আলাদা |
| Signature motif | — | **Dice-pip dot grid** (`.bg-pips`) — login background ও empty state-এ |
| Login | Split screen বা সরাসরি app | **Centered card**, এক card-এ Log in / Sign up segmented switch, pip background + লাল glow, theme toggle উপরে |
| Sidebar | ফ্ল্যাট লম্বা তালিকা বা icon-only | Section-ভাগ (Browser / Team / Account), উপরে "New profile" CTA, "Soon" badge |
| Header | Promo + notification + account | শুধু **breadcrumb** + account menu (theme সেখানে) — page title page-এর ভেতরে |
| Profile list | Toolbar-এ অনেক button | Page header (title + count + CTA) → card-এর ভেতরে toolbar (search, All/Running segmented, OS filter, refresh) → selection bar শুধু select করলে → table → pagination |
| Status | শুধু button | Row-এ **Running** dot + Open / Stop / Starting… state |
| Create profile | Top tabs (GoLogin, Dolphin) বা single form (Kameleo) | **৩ column:** নম্বরযুক্ত vertical section nav (scroll-spy) · section-ভাগ form · live Summary — ছোট window-এ nav/summary লুকায় |
| Empty state | Icon + text | Pip background + brand-tinted icon + পরবর্তী action |

---

## 4. Page-by-page plan ও অবস্থা

| Page | Route | অবস্থা | কী আছে |
|---|---|---|---|
| Login / Sign up | `/auth` | ✅ নতুন design | Centered card, segmented mode, email validation, password show/hide, OTP "Send code" + 60s resend countdown, terms checkbox; অকেজো social login / "Remember" / "Forgot" সরানো |
| App shell | `/dashboard/*` | ✅ | Sectioned sidebar, breadcrumb header, account menu + theme, loading = logo pulse |
| Profiles | `/dashboard/profiles` | ✅ নতুন design | Page header (count · running), search (নাম/ID/proxy/platform), All/Running, OS filter, refresh, multi-select + "Open selected", table (#, Profile + copy ID, Environment, Proxy, Platforms, Remark, Created, Status), Open/Stop with states, pagination (20/page), skeleton, error + retry, empty states |
| New profile | `/dashboard/new-profiles` | ✅ layout · ⚠️ ভেতরের form | Numbered section nav + scroll-spy, section header + description, live Summary (+ "New user-agent"), footer Cancel / Create profile; ভেতরের field-গুলো (GeneralSection, ProxySection, FingerprintSection) পুরনো component, শুধু token-এ রং বদলানো |
| Groups | `/dashboard/groups` | ✅ সৎ empty state | Group API নেই — "coming soon" + back link |
| Proxies, Extensions, Members, Audit, Billing, Settings, Trash | — | ⏸ Soon | Backend API তৈরি হলে (PROJECT_PLAN.md R1–R3) |
| Dashboard overview | `/dashboard` | ⏸ | এখন Profiles-এ redirect |

## 5. পরের ধাপ — অবস্থা

| # | কাজ | অবস্থা |
|---|---|---|
| 1 | Code-এর `SunBrowser`/`FlowerBrowser` → `chromium`/`firefox` (store, selector, UA) | ✅ |
| 2 | FingerprintSection: ১৪টা tooltip নিজের ভাষায়; ১৭টা repeated segmented block → shared `SegmentedTabs`; debug "check" button সরানো (১৪৩০ → ১০৯১ লাইন) | ✅ |
| 3 | Form label একরূপ (৪০টা label — `w-32`, right-aligned, `font-medium`, muted) | ✅ · নিজে বানানো dropdown → shadcn `Select` বাকি |
| 4 | Dashboard overview (`/dashboard`): stat cards, recent profiles + Open/Stop, OS breakdown, shortcuts; shared `useRunStore` | ✅ |
| 5 | Browser start page (inline CSS, DiceLogin logo, light/dark, escaped) ও OTP email template | ✅ |
| 6 | Plan usage card | ⏸ plan/quota API লাগবে |
| 7 | নিজে বানানো dropdown (OS, browser version, group, proxy) → shadcn `Select`/`DropdownMenu` | ⏸ |


---

## 6. AdsPower-copy audit (২য় দফা) — New profile redesign

Browser নাম: **DiceCore** (Chromium engine) · **DiceFox** (Firefox engine, এখনো launch হয় না — "Soon")। নামের পাশে engine সবসময় লেখা থাকে। Icon নিজস্ব dice face (`EngineIcon`) — Chromium/Firefox logo সরানো (Google/Mozilla trademark)।

| # | আগে (AdsPower-এর মতো) | এখন |
|---|---|---|
| 1 | Kernel card + version caret | Engine card (DiceCore/DiceFox) + আলাদা "Version" select |
| 2 | OS: checkbox + icon + caret box ×5 | Icon-সহ segmented control |
| 3 | "All / UA 146" dropdown + copy/refresh icon | Editable UA textarea + "Regenerate" / "Copy" button |
| 4 | বাধ্যতামূলক "Ungrouped" + Tags | সরানো (group/tag API নেই) |
| 5 | "Formats: JSON, Netscape…" + Merge cookie | সরানো (cookie save/apply হতো না) |
| 6 | Remark 0/1500 | Notes 0/500 |
| 7 | Custom / Saved Proxies / Proxy Provider + Buy Proxy | Direct / Through a proxy |
| 8 | "No Proxy (Local network), SSH, HTTPS, HTTP, Socks5" | HTTP / HTTPS / SOCKS5 (SSH launch হয় না) |
| 9 | IP checker: IP2Location / ip-api / IPFoxy | সরানো — "Test connection" ফল card |
| 10 | "Check the network", "Change IP URL" | **Quick paste** (পুরো proxy লাইন paste → নিজে ভাগ হয়) |
| 11 | AdsPower-ক্রমে platform list + 2FA layout | যেকোনো website (বর্ণানুক্রমিক suggestion) + account card |
| 12 | ২০+ fingerprint row (WebRTC Forward/Replace/…, Hardware noise …) | **Privacy:** শুধু WebRTC (৩টা নিজস্ব option card) ও Language — দুটোই launch-এ প্রয়োগ হয় |
| 13 | DB-তে AdsPower শব্দ (`Disabled`, `BasedOnIP`, `Close`) | নতুন profile নিজস্ব মান লেখে (`protect`, `public_only`, `system`/`custom`); পুরনো column default-গুলো migration-এ বদলানো বাকি |

**Launch-এ এখন যা সত্যিই প্রয়োগ হয়:** User-Agent, proxy (fail-closed), WebRTC policy (`--force-webrtc-ip-handling-policy`), ভাষা (`--lang`, `--accept-lang`), account site + start page tab (শুধু http/https URL)।
