# Responsive audit — website, account/admin, desktop app

তারিখ: ২০২৬-১২-০৭। Dev server-এ (website :3000, desktop app :8000, dev database) headless Chrome দিয়ে মাপা হয়েছে।

## অবস্থা (২০২৬-১২-০৭, ঠিক করার পর)

আবার মাপার ফল (৬১টা page, সব screen size, sign in আর sign out দুই অবস্থায়):

- কোনো page আর screen-এর চেয়ে চওড়া নয়।
- ফোনে ১২px-এর কম লেখা নেই।

**ঠিক হয়েছে ✅**

| # | কাজ |
|---|---|
| ১–৪ | দুই app-এর CSS-এ grid-এর ঘরে `min-width: 0`। Billing tab সারি scroll হয়, device তালিকা ভাঙে। |
| ৫ | ২২০০px-এর বেশি screen-এ লেখা ধাপে বড় হয় (১১২.৫% / ১২৫% / ১৫০%)। |
| ৬ | Account/admin-এর content সর্বোচ্চ 96rem, মাঝখানে। Page-এর বর্ণনা আর billing-এর লেখা পড়ার মতো চওড়া। |
| ৭ | Desktop-এর New profile form সর্বোচ্চ `max-w-5xl`। |
| ৮ | Desktop app-এ zoom: Ctrl + / − / 0 আর Settings → Appearance → Interface size (৮০–২০০%), মনে থাকে (`electron/zoom.ts`)। |
| ৯ | Desktop sidebar ১২৮০px-এর নিচে শুধু icon দেখায়। নিচের বোতাম দিয়ে ছোট বা বড় রাখা যায়, পছন্দ মনে থাকে। |
| ১০ | Profiles table: জায়গা কম হলে #, Platforms, Remark আর Last opened কলাম লুকায় (container query)। |
| ১২ | Touch screen-এ ছোট link আর বোতামে অদৃশ্য বড় চাপার জায়গা (`tap` utility), বড় theme বোতাম, docs code tab আর slider thumb। |
| ১৩ | Touch screen-এ ১০–১১px লেখা ১২px হয়। |
| ১৪ | Staff আর Coupons table ফোনে পাশে scroll হয়। |
| ১৫ | New profile-এর পুরনো "Version" লেখা, আর docs-এর getting-started, profiles ও troubleshooting-এ "Chrome install করুন" লেখা বদলানো। |
| নতুন | Sign out অবস্থায় 768px tablet-এ header 810px হয়ে যেত। এখন 1024px-এর নিচে mobile menu দেখায়। |
| ধাপ ৫ | `frontend/scripts/responsive-check.mjs` (`pnpm test:responsive`) CI-তে চলে; কোনো page চওড়া হলে CI ব্যর্থ হয়। |

**বাকি**

- **#১১ কম উচ্চতা (৬০০px)**: আলাদা কিছু করা হয়নি। এখন zoom ৯০% বা ৮০% করে বেশি জায়গা পাওয়া যায়।
- **ধাপ ৬, হাতে দেখা বাকি**:
  - খোলা dialog আর drawer;
  - dark mode;
  - আসল iPhone আর Android;
  - অনেক data সহ desktop table।

## কীভাবে মাপা হয়েছে

- **৬১টা page**:
  - website: ২১টা (home, docs, blog, pricing, download, login…);
  - account: ১১টা;
  - admin: ১৭টা;
  - desktop app: ১২টা।
- **Screen size**:

  | Device | মাপ (px) |
  |---|---|
  | ফোন | 360×740, 390×844 |
  | Tablet | 768×1024, 1024×768 |
  | Laptop | 1366×768 |
  | Full HD | 1920×1080 |
  | 2K | 2560×1440 |
  | 4K / TV | 3840×2160 |
  | Desktop app-এর সবচেয়ে ছোট window | 1000×600 |

- **প্রতিটা page-এ যা দেখা হয়েছে**:
  - page স্ক্রিনের চেয়ে চওড়া কিনা (পাশে scroll বা লেখা কাটা);
  - কোনো content লুকিয়ে কেটে যাচ্ছে কিনা;
  - আঙুলে চাপার জন্য বোতাম খুব ছোট কিনা (৩২px-এর কম);
  - লেখা ১২px-এর কম কিনা;
  - বড় screen-এ লেখার লাইন খুব লম্বা কিনা।
- ফোন আর tablet-এ mobile menu খুলেও মাপা হয়েছে।
- গুরুত্বপূর্ণ জায়গাগুলোর screenshot চোখে দেখে মিলিয়ে নেওয়া হয়েছে।

## যা ঠিক আছে ✅

- **Tablet (768, 1024)**: সব page ঠিক, কিছু কাটে না।
- **Laptop আর Full HD (1366, 1920)**: সব page ঠিক।
- **Mobile menu**: website-এর menu আর account/admin-এর sidebar drawer ফোনে ঠিকমতো খোলে।
- **Desktop app 1000px**: কোনো page পুরো window-এর বাইরে যায় না।

---

## P1 — ফোনে আসলেই ভাঙা (আগে ঠিক করতে হবে)

চারটাতেই কারণ একই। Grid বা flex-এর ঘরে `min-w-0` না থাকলে ভেতরের চওড়া জিনিস (code block, table, tab-এর সারি) ঘরটাকে টেনে বড় করে। তখন পুরো page স্ক্রিনের চেয়ে চওড়া হয়ে যায়। ফোনের browser page ছোট করে দেখায়, বা লেখা ডানে কেটে যায়।

| # | Page | কত বেশি চওড়া (390px ফোনে) | কোথায় | সমাধান |
|---|---|---|---|---|
| 1 | Home `/` | +287px (page 677px) | `frontend/src/app/(site)/page.tsx:229-230` — developer অংশের grid; `start-profile.js` code block ঘরটাকে 657px করে | grid-এর দুই ঘরে `min-w-0`; code block-এ `overflow-x-auto` |
| 2 | Pricing `/pricing` | +193px | `frontend/src/app/(site)/pricing/page.tsx:120-121` — "Compare plans" table-এর grid ঘর | grid ঘরে `min-w-0` (table-এর `overflow-x-auto` তখন কাজ করবে) |
| 3 | Admin → Billing | +87px | tab-এর সারি (Subscriptions… Coupons) | tab সারির বাবা-ঘরে `min-w-0`, সারিতে `overflow-x-auto` |
| 4 | Admin → User details | +68px | `frontend/src/app/admin/users/[id]/page.tsx:196-206` — "Signed-in devices" তালিকা | তালিকার item-এ `min-w-0`, নামে `truncate` |

এগুলোর ফলে:

- **Home**: বড় শিরোনাম ("One clean browser") আর নিচের লেখা ডানে কাটা যায়।
- **Home আর pricing**: উপরের menu বোতাম কিনারায় অর্ধেক কাটা থাকে।

**আবার যাতে না হয়:**

- grid বা flex ঘরের ভেতরে table বা code থাকলে সবসময় `min-w-0` দেওয়ার নিয়ম রাখতে হবে।
- নিচের "CI-তে responsive test" ধাপ এটা প্রতিবার ধরবে।

## P2 — বড় screen আর TV (2K, 4K)

### ৫. Website: 4K-তে মাঝখানে ছোট একটা দ্বীপ
- **সমস্যা**:
  - সব content সর্বোচ্চ 1152px চওড়া (`.site-container` = `max-w-6xl`, `globals.css:353`);
  - লেখা 14px;
  - 3840px screen-এ দুই পাশে ১৩০০px করে ফাঁকা থাকে আর লেখা খুব ছোট দেখায়।
- **সমাধান**:
  - বড় screen-এ root font-size ধাপে ধাপে বাড়ানো, যাতে পুরো UI একসাথে বড় হয়। যেমন ≥1920-এ 112.5%, ≥2560-এ 125%, ≥3200-এ 150%।
  - `2xl`-এ `.site-container` একটু চওড়া করা (`max-w-7xl`)।
  - বড় ছবির `sizes` সেই অনুযায়ী ঠিক করা।

### ৬. Account / Admin: content পুরো 3600px জুড়ে টানা
- **সমস্যা**:
  - card আর table কিনারা থেকে কিনারা পর্যন্ত টানা;
  - ছোট লেখা এক লাইনে 1500–2000px লম্বা (যেমন Billing-এর "Until Jan 1, 2027…", Admin → Releases-এর লেখা)।
- **সমাধান**:
  - `AppShell`-এর `<main>`-এর ভেতরে `mx-auto w-full max-w-screen-2xl` (1536px)।
  - লম্বা লেখার অনুচ্ছেদে `max-w-prose`।
  - উপরের মতো root font-size বাড়ানো।

### ৭. Desktop app: form আর page সীমাহীন চওড়া
- **সমস্যা**: 4K-তে New profile form-এর ঘর প্রায় 1850px লম্বা; লেখা ছোট।
- **সমাধান**: form-এ `max-w-4xl/5xl`। Profile বা proxy table পুরো চওড়াই থাকতে পারে।

### ৮. Desktop app-এ zoom নেই
- **সমস্যা**:
  - `electron/main.ts:54`-এ `Menu.setApplicationMenu(null)`, তাই Ctrl + / Ctrl − / Ctrl 0 কাজ করে না।
  - 4K monitor-এ Windows scaling 100% থাকলে সব খুব ছোট দেখায়, বড় করার উপায় নেই।
- **সমাধান**:
  - Settings-এ "Interface size" (80% – 150%) রাখা।
  - Ctrl + / − / 0 shortcut (`before-input-event` → `webContents.setZoomFactor`)।
  - বেছে নেওয়া মাপ মনে রাখা।

## P3 — Desktop app ছোট window-এ (1000×600 থেকে 1366×768)

### ৯. Sidebar সবসময় 240px
- **সমস্যা**: `desktop/src/features/dashboard/components/Sidebar.tsx:19`। 1000px window-এ content-এর জন্য মাত্র ~730px থাকে।
- **সমাধান**: 1280px-এর নিচে শুধু-icon sidebar (64px), সাথে বড় করার বোতাম; পছন্দ মনে রাখা।

### ১০. চওড়া table ভেতরে পাশে scroll হয়
- **সমস্যা**:
  - profiles `min-w-[1040px]`, proxies 880px, extensions / team / trash 760px;
  - 1000–1366px window-এ তালিকা পাশে scroll করতে হয়, ডানের "Open" বা action বোতাম চোখের বাইরে চলে যায়।
- **সমাধান**:
  - container query দিয়ে কম দরকারি কলাম (notes, last opened, tags) ছোট জায়গায় লুকানো;
  - নামের কলাম আর action কলাম `sticky` রাখা।
- **দ্রষ্টব্য**: dev database-এ profile ছিল না। তাই এটা code থেকে হিসাব করা; data দিয়ে আরেকবার দেখতে হবে।

### ১১. কম উচ্চতা (600px)
- **সমস্যা**:
  - New profile-এ উপরের bar আর নিচের "Create profile" bar-এর মাঝে মাত্র ২–৩টা ঘর দেখা যায়;
  - Profiles-এ 1000px-এ filter-এর সারি ভেঙে refresh বোতাম একা দ্বিতীয় লাইনে চলে যায়।
- **সমাধান**:
  - কম উচ্চতায় padding কমানো (`max-h` media query);
  - filter সারিতে search ঘর ছোট হতে দেওয়া, refresh বোতাম একই লাইনে রাখা।

## P4 — ফোন আর tablet-এ আঙুলে চাপা ও পড়া

### ১২. ছোট বোতাম বা link
আঙুলে চাপার জন্য কমপক্ষে 44px দরকার (Apple 44, Android 48)।

| কোথায় | এখন |
|---|---|
| Footer-এর theme বোতাম (সব website page) | 30×28 |
| Footer link (`support@…` ইত্যাদি) | 20px উঁচু |
| "← Back to site" (login, forgot password), breadcrumb "Blog" / "Documentation" | 18–20px |
| `/docs/api`-এর code ভাষার tab (cURL, PHP…) | 24–30px চওড়া; page-এ মোট ২১টা ছোট |
| Pricing-এর slider | track 8px উঁচু |
| Account → Usage-এর "7 days / 30 days" | 28px |
| Admin-এর switch | 44×24 |
| Admin → Content-এর drag handle আর "Open on the website" icon | 24×24 আর 12×12 |
| Admin table-এর email link | 18px |

**সমাধান**: একটা utility, যেমন `@media (pointer: coarse) { .touch-target { min-height: 44px; min-width: 44px } }`। এটা বোতাম আর link-এ লাগানো, বা ভেতরে না বাড়িয়ে চাপার জায়গা বাড়ানো (padding বা `::after`)।

### ১৩. ১১px লেখা
- **কোথায়**:
  - Pricing-এর ছোট label ("profiles", "per profile");
  - chart-এর তারিখ (Account → Usage, Admin dashboard);
  - admin-এর badge (`text-[11px]`: Active, Published, Super admin…)।
- **সমাধান**: ফোনে কমপক্ষে 12px।

### ১৪. Admin → Staff table ফোনে কাটা
- **সমস্যা**: card-এ `overflow-hidden`, table 377px কিন্তু জায়গা 326px, তাই 2FA কলামের কিনারা কাটে।
- **সমাধান**: `overflow-x-auto`, বা ফোনে card আকারে সারি।

## অন্য যা পাওয়া গেছে

- **১৫. পুরনো লেখা**: `desktop/src/features/dashboard/components/newProfile/BrowserSection.tsx:94`-এ লেখা "Auto uses the Chrome on each computer. A fixed version needs that DiceCore engine…"। নিজস্ব engine আসার পর এটা আর ঠিক নয়। নতুন লেখা: "Auto uses the newest DiceCore and keeps it up to date. A fixed version always runs exactly that version."

## যা এখনও মাপা হয়নি

- **Login আর signup, sign out অবস্থায়**: পরীক্ষার সময় sign in ছিল, তাই admin-এ চলে গেছে। একই `AuthCard` ব্যবহার করা forgot-password ঠিক আছে।
- **খোলা dialog, drawer, dropdown**: mobile menu ছাড়া বাকিগুলো, যেমন New profile drawer, cookie dialog, admin dialog।
- **অনেক data সহ table**: dev database-এ data কম।
- **Dark mode**।
- **আসল device**:
  - iPhone Safari (notch বা safe-area, ১০০vh সমস্যা);
  - Android Chrome;
  - ফোন আড়াআড়ি (landscape);
  - TV browser — বেশিরভাগ TV 960 বা 1920 CSS px-এ দেখায়, যা tablet বা Full HD মাপে মোটামুটি ধরা পড়েছে।
- **Print** (invoice)।

---

## ১০০% responsive করতে কাজের ক্রম

| ধাপ | কাজ | সময় (আনুমানিক) |
|---|---|---|
| ১ | P1 — ফোনে চওড়া হওয়া ৪টা page ঠিক করা (#১–৪) আর Staff table (#১৪) | ½ দিন |
| ২ | বড় screen: root font-size ধাপে বাড়ানো, account/admin আর desktop form-এ max-width (#৫–৭) | ১ দিন |
| ৩ | Desktop app: zoom setting আর shortcut (#৮), ছোট sidebar (#৯), table কলাম লুকানো ও sticky (#১০), কম উচ্চতা (#১১) | ২ দিন |
| ৪ | আঙুলে চাপার মাপ আর ছোট লেখা (#১২–১৩), পুরনো লেখা (#১৫) | ১ দিন |
| ৫ | এই audit script repo-তে রাখা (`pnpm test:responsive`) আর CI-তে চালানো: page স্ক্রিনের চেয়ে চওড়া হলে CI ব্যর্থ হবে | ½ দিন |
| ৬ | Dialog বা drawer খোলা অবস্থা, sign-out অবস্থা, dark mode, আসল ফোন বা tablet-এ হাতে দেখা | ½ দিন |

মোট আনুমানিক ৫ দিন।
