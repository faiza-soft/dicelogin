# DiceLogin Design System

> **Version:** 1.0 · **তারিখ:** 2026-11-29 · **Audience:** Frontend developer ও designer
> **Source of truth:** [`apps/desktop/src/app/globals.css`](../apps/desktop/src/app/globals.css) — সব token সেখানে। এই ফাইল তার ব্যাখ্যা ও নিয়ম।

---

## 1. Audit — আগে কী ছিল (refactor-এর আগে)

| বিষয় | আগে | সমস্যা |
|---|---|---|
| Brand | "AdsPower" নাম, logo, login image (AdsPower UI screenshot + "No more bans!") | অন্যের brand; বিভ্রান্তিকর বার্তা |
| Title / favicon | "Create Next App", Next.js default favicon | — |
| Font family | `Geist` (sans) + `Poppins` load, কিন্তু Poppins কোথাও ব্যবহার হয় না; mono নেই | অপ্রয়োজনীয় download, heading-এ পরিচয় নেই |
| Font size | ৮ রকম: `text-sm` (172), `text-xs` (29), `text-md` (4 — **Tailwind-এ নেই**, কাজ করে না), `text-base` (4), `text-lg` (2), `text-xl`, `text-2xl`, `text-3xl`, `text-[13px]`, `text-[12px]`, `text-[10px]` | অসংগত scale, invalid class |
| Font weight | `medium` 52, `semibold` 44, `bold` 4 | Heading-এ কখনো bold, কখনো semibold |
| রং | ৪৫০+ hardcoded: gray 261, blue 195, white 72, red 8, slate 6, indigo 3; hex `#F2F2F2` ×18, `#F9F9F9`, `#F6F7F8`, `#FFFFFF`, `#a5d63f`, `#3b82f6` | Brand রং (লাল) নেই; dark mode অসম্ভব |
| Theme | shadcn-এর `.dark` token ছিল কিন্তু চালু করার কোনো ব্যবস্থা নেই; "Themes" menu item কাজ করে না | — |
| Radius | ৭ রকম: `rounded-md` 79, `rounded-lg` 30, `rounded` 20, `rounded-sm` 17, `rounded-full` 12, `rounded-xl` 6, `rounded-none` 2 | একই ধরনের element-এ আলাদা radius |
| Layout | Sidebar-এ ৭টা link, তার ৪টা (Proxies, Extensions, Trash, Cloud Number) 404; header-এ অকেজো refresh/list button | Dead link |
| Scrollbar | Hardcoded slate রং | Dark-এ মানায় না |

## 2. Brand

| Asset | File | কোথায় ব্যবহার |
|---|---|---|
| Icon (mark) | `public/brand/dicelogin-mark.png` | Loading screen, login brand panel, ছোট জায়গা |
| Logo — light theme | `public/brand/dicelogin-logo-light.png` ("Dice" কালো) | Light theme |
| Logo — dark theme | `public/brand/dicelogin-logo-dark.png` ("Dice" সাদা) | Dark theme |
| Favicon | `src/app/favicon.ico` (16/32/48) | Browser tab |
| App icon | `src/app/icon.png` (512), `src/app/apple-icon.png` (180, সাদা tile) | Next metadata |
| Desktop icon | `electron/assets/icon.png`, `electron/assets/icon.ico` (16–256) | Electron window, installer |
| Original source | `assets/brand-source/*` | পুনরায় generate করার জন্য |

**ব্যবহার:** প্রতি screen-এ logo **একবারই** (app-এ sidebar-এ, login-এ card-এ)। সবসময় `<Logo />` component (`src/components/brand/Logo.tsx`) — `variant="full" | "mark"`, `height` px। এটা theme অনুযায়ী নিজেই ঠিক image দেখায় (CSS `dark:`, hydration-safe)।
**নিয়ম:** logo-র রং বদলানো, stretch করা, shadow/outline দেওয়া নিষেধ। চারপাশে অন্তত icon-এর উচ্চতার ২৫% ফাঁকা জায়গা।

**Brand red:** `#E5000F` (logo থেকে মাপা)। Dark theme-এ contrast-এর জন্য `#F0101E`।

## 3. Theme

- তিনটা mode: **Light · Dark · System** (default = System — OS-এর setting অনুসরণ করে)।
- Library: `next-themes` (`src/provider/themeProvider.tsx`), `<html class="dark">`, storage key `dicelogin-theme`।
- Toggle: `src/components/theme/ThemeToggle.tsx` — header-এর user menu ও login page-এ।
- Electron window-এর `backgroundColor` OS theme অনুযায়ী (`#0b0b0e` / `#f6f6f7`) — load-এর আগে সাদা ঝলক হয় না।

## 4. Color tokens

**নিয়ম:** component-এ কখনো `gray-500`, `blue-600`, `#F2F2F2` লেখা যাবে না — শুধু নিচের token। (ব্যতিক্রম: তৃতীয় পক্ষের brand logo, যেমন Windows/Google icon।)

| Token (Tailwind class) | Light | Dark | কোথায় |
|---|---|---|---|
| `background` | `#F6F6F7` | `#0B0B0E` | App canvas (page-এর পেছনে) |
| `foreground` | `#18181B` | `#F4F4F5` | প্রধান লেখা |
| `card` | `#FFFFFF` | `#141417` | Card, table, panel, header |
| `popover` | `#FFFFFF` | `#18181C` | Dropdown, menu, modal |
| `primary` | `#E5000F` | `#F0101E` | Primary button, active tab, link, focus ring |
| `primary-hover` | `#C4000D` | `#FF2D3A` | Primary button hover |
| `primary-foreground` | `#FFFFFF` | `#FFFFFF` | Primary button-এর লেখা |
| `primary-soft` | `#FDECED` | red 14% | Selected item-এর পটভূমি, avatar |
| `muted` | `#F4F4F5` | `#1F1F24` | Segmented control bg, table header, input fill |
| `muted-foreground` | `#71717A` | `#A1A1AA` | Label, secondary text, icon |
| `subtle-foreground` | `#A1A1AA` | `#71717A` | Placeholder, hint, disabled |
| `accent` | `#F4F4F5` | `#222228` | Hover পটভূমি (menu item, row) |
| `border` | `#E4E4E7` | `#27272D` | Divider, card border |
| `input` | `#D4D4D8` | `#34343B` | Input border |
| `destructive` | `#B91C1C` | `#F87171` | Error লেখা, delete |
| `success` | `#16A34A` | `#4ADE80` | Proxy OK, saved |
| `warning` | `#D97706` | `#FBBF24` | Plan expiry, সতর্কতা |
| `info` | `#2563EB` | `#60A5FA` | তথ্যমূলক badge |
| `sidebar*` | white / red-soft active | `#111114` / red 14% active | Sidebar |

> **Primary লাল আর destructive:** brand রং লাল হওয়ায় delete-এর মতো destructive action কখনো solid primary button হবে না — `outline` বা `ghost` + `text-destructive` + confirm dialog।

## 5. Typography

### Font family

| Token | Font | কোথায় |
|---|---|---|
| `font-sans` (default) | **Geist** | সব UI লেখা — label, input, table, button |
| `font-heading` | **Poppins** (500/600/700) | Page title, section heading, brand বার্তা — logo-র geometric wordmark-এর সাথে মেলে। `h1–h3`-এ আপনা আপনি |
| `font-mono` | **Geist Mono** | Profile ID, IP, User-Agent, API key, code |

সব font `next/font` দিয়ে build-এর সময় self-host হয় (offline Electron-এ কাজ করে)।

### Type scale (desktop app — ঘন UI, body 14px)

| Role | Class | Size / line-height | Weight | উদাহরণ |
|---|---|---|---|---|
| Display | `text-4xl font-heading` | 36 / 40 | 600 | Login brand headline |
| Page title | `text-lg font-heading` (`h1`) | 18 / 28 | 600 | Header-এর "Profiles" |
| Section title | `text-base font-heading` (`h2`) | 16 / 24 | 600 | Card / dialog title |
| Body (default) | `text-sm` | 14 / 20 | 400 | সাধারণ লেখা, table cell, input |
| Label / button | `text-sm font-medium` | 14 / 20 | 500 | Form label, button |
| Caption | `text-xs` | 12 / 16 | 400–500 | Hint, helper, badge, section divider |
| Overline | `text-[11px] uppercase tracking-wider font-medium` | 11 / 16 | 500 | Sidebar section label (একমাত্র অনুমোদিত arbitrary size) |
| Micro | `text-[10px] font-medium` | 10 | 500 | "Soon" badge |

**নিয়ম:** `text-md`, `text-[13px]`, `text-[12px]` নিষেধ। `font-bold` শুধু brand/marketing-এ; UI heading = `font-semibold`।

## 6. Spacing, size, radius, elevation

| বিষয় | নিয়ম |
|---|---|
| Grid | 4px — `1`=4, `2`=8, `3`=12, `4`=16, `5`=20, `6`=24 |
| Page padding | `p-4` (content), header `px-6` |
| Card padding | `p-4` / `p-5` |
| Control height | `h-9` (36px) default · `h-8` compact (toolbar, segmented) · `h-10` form input |
| Sidebar | `w-60` (240px) · item `h-9` |
| Header | `h-14` (56px) · breadcrumb |
| Radius | `rounded-sm` 4px (badge, checkbox, segmented inner) · `rounded-md` 6px (button, input, tab, menu item) · `rounded-lg` 8px (card, dropdown, modal) · `rounded-full` (avatar, pill)। `rounded`/`rounded-xl` ব্যবহার না করা |
| Elevation | Border-প্রধান design। `shadow-xs` segmented active · `shadow-lg` dropdown/modal মাত্র |
| Icon | `lucide-react`, `strokeWidth={1.75}` · 14 (inline/badge), 16 (button/menu), 18 (sidebar nav) |
| Motion | `transition-colors` 150ms; বড় animation নয় |

## 7. App structure

```
┌──────────────┬───────────────────────────────────────────────┐
│ Sidebar 240  │ Header 56: Page title          [avatar ▾]     │
│ ┌──────────┐ ├───────────────────────────────────────────────┤
│ │ Logo     │ │                                               │
│ ├──────────┤ │  main (scroll, p-4, bg-background)            │
│ │+ New     │ │   └ page content (card / table)               │
│ ├──────────┤ │                                               │
│ │BROWSER   │ │                                               │
│ │ Profiles │ │                                               │
│ │ Groups   │ │                                               │
│ │ Proxies ◦│ │                                               │
│ │ Extens. ◦│ │                                               │
│ │TEAM      │ │                                               │
│ │ Members ◦│ │                                               │
│ │ Audit   ◦│ │                                               │
│ │ACCOUNT   │ │                                               │
│ │ Billing ◦│ │                                               │
│ │ Settings◦│ │                                               │
│ │ Trash   ◦│ │                                               │
│ └──────────┘ │                                               │
└──────────────┴───────────────────────────────────────────────┘
◦ = "Soon" (disabled, page তৈরি হলে চালু) — PROJECT_PLAN.md §9
```

| Area | File |
|---|---|
| App shell | `src/app/dashboard/layout.tsx` |
| Sidebar + nav data | `src/features/dashboard/components/Sidebar.tsx`, `src/constants/data.ts` (`sidebarSections`, `pageTitles`) |
| Header + user menu + theme | `src/features/dashboard/components/Header.tsx` |
| Auth layout | `src/features/auth/components/AuthLayout.tsx`, `LeftSlider.tsx` (brand panel), `AuthHeader.tsx` |

নতুন page যোগ করার ধাপ: route তৈরি → `sidebarSections`-এ `soon` সরানো → `pageTitles`-এ নাম।

## 8. Component নিয়ম

| Component | Spec |
|---|---|
| Primary button | `h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover` |
| Secondary button | `h-9 rounded-md border border-border bg-card hover:bg-accent` |
| Ghost / icon button | `rounded-md hover:bg-accent text-muted-foreground` |
| Input | `h-10 rounded-md border border-input bg-card px-3 text-sm placeholder:text-subtle-foreground focus:border-foreground/40 focus:ring-3 focus:ring-foreground/[0.06]` — **focus নিরপেক্ষ, লাল শুধু error-এ** (brand red ও error red একই রকম দেখায়) |
| Segmented control | Container `rounded-md bg-muted p-1`; active `bg-card text-primary shadow-xs`; inactive `text-muted-foreground` |
| Table | Card-এর ভেতরে; header `bg-muted text-xs font-medium text-muted-foreground`; row `border-b border-border hover:bg-accent` |
| Dropdown / menu | `rounded-lg border border-border bg-popover p-1.5 shadow-lg`; item `h-9 rounded-md hover:bg-accent` |
| Tooltip | `bg-foreground text-background text-xs rounded-md` |
| Badge | `rounded-sm px-1.5 text-[10px]/xs font-medium` + semantic রং |
| Toast | react-hot-toast, popover token দিয়ে theme-aware (`layout.tsx`) |
| Empty / loading / error | প্রতিটা data view-এ তিনটাই বাধ্যতামূলক; loading = skeleton বা logo mark pulse |

## 9. বাকি কাজ (design debt)

| # | বিষয় | কোথায় |
|---|---|---|
| ~~1~~ | ✅ OS icon এখন `text-foreground`; iOS-এ ভুল Android icon ঠিক করা | `OsConfigSelector.tsx` |
| ~~2~~ | ✅ Overview panel-এ Lorem ipsum-এর বদলে live profile সারাংশ | `OverviewContain.tsx` |
| ~~3~~ | ✅ Profiles table card-এর ভেতরে, cell layout ঠিক | `app/dashboard/profiles/page.tsx` |
| 4 | Social login (Google/Facebook/vk), "Remember password", "Forget password" অকেজো | Auth forms |
| 5 | `FingerprintSection.tsx` (১৪০০+ লাইন) — repeated segmented control → shared `<SegmentedTabs>` | newProfile |
| 6 | shadcn `components/ui/*` পুরোপুরি ব্যবহার হয় না — নিজের তৈরি dropdown/modal-এর বদলে `DropdownMenu`, `Dialog`, `Select` | সব জায়গায় |
| 7 | Dashboard overview page (stats, recent profiles, plan usage) — এখন `/dashboard` সরাসরি Profiles-এ যায় | PROJECT_PLAN.md §9 |
