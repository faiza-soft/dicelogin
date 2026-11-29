# dicelogin — Multi-Profile Browser Platform: Project Plan

> **Status:** Draft v1 · **তারিখ:** 2026-11-29 · **Audience:** Product owner + dev team
> **Note:** "(অনুমান)" চিহ্নিত অংশগুলো §0-এর অনুমানের উপর দাঁড়িয়ে; সিদ্ধান্ত বদলালে এগুলো আপডেট করতে হবে। "[Spike]" মানে S0-তে যাচাই করতে হবে।

---

## সূচিপত্র

0. [অনুমান ও খোলা সিদ্ধান্ত](#0-অনুমান-ও-খোলা-সিদ্ধান্ত)
1. [Product Vision ও Target User](#1-product-vision-ও-target-user)
2. [Scope](#2-scope)
3. [Feature তালিকা (Release অনুযায়ী)](#3-feature-তালিকা-release-অনুযায়ী)
4. [System Architecture](#4-system-architecture)
5. [Business Logic](#5-business-logic)
6. [Database Schema](#6-database-schema)
7. [API Specification](#7-api-specification)
8. [Desktop Client (Electron) Design](#8-desktop-client-electron-design)
9. [UI / Page Plan](#9-ui--page-plan)
10. [Security Plan](#10-security-plan)
11. [বর্তমান Codebase থেকে Migration](#11-বর্তমান-codebase-থেকে-migration)
12. [User Stories ও Backlog](#12-user-stories-ও-backlog)
13. [Roadmap](#13-roadmap)
14. [Testing Strategy](#14-testing-strategy)
15. [Deployment ও Infrastructure](#15-deployment-ও-infrastructure)
16. [Cost Estimate](#16-cost-estimate)
17. [Risks](#17-risks)
18. [Definition of Done ও Working Rules](#18-definition-of-done-ও-working-rules)
19. [Glossary](#19-glossary)

---

## 0. অনুমান ও খোলা সিদ্ধান্ত

### অনুমান

| # | অনুমান | ভিত্তি |
|---|---|---|
| A1 | পণ্যটা **SaaS** — user signup করবে, team বানাবে, plan কিনবে | বর্তমান code-এ signup/OTP/role/referral আছে |
| A2 | Target: agency, e-commerce seller, social media manager, QA / ad-verification team — যারা **নিজের বা client-এর বৈধ account** চালায় | বৈধ বাজার |
| A3 | বর্তমান stack থাকবে: TypeScript · Electron + Next.js (desktop) · Express + PostgreSQL + Prisma (server) | ইতিমধ্যে বানানো |
| A4 | আগের "Custom Privacy Browser" plan এই প্রজেক্টের অংশ নয় | দুটো পরস্পরবিরোধী |
| A5 | Team: ২ জন developer (১ full-stack, ১ desktop/Electron), দিনে ৮ ঘণ্টা | timeline-এর ভিত্তি |

### খোলা সিদ্ধান্ত (Product owner-এর)

| # | প্রশ্ন | সুপারিশ |
|---|---|---|
| D1 | পণ্যের নাম ও logo ("AdsPower" ব্যবহার করা যাবে না) | — |
| D2 | বিক্রির বাজার → billing provider | আন্তর্জাতিক: Paddle; দেশি: SSLCommerz/bKash |
| D3 | Developer সংখ্যা | ২ |
| D4 | Kernel source | Chrome for Testing (stock) |
| D5 | Object storage | Cloudflare R2 |
| D6 | Plan ও দাম (§5.5) | প্রস্তাবিত table |
| D7 | Server hosting | একটা VPS + managed PostgreSQL (§15) |

---

## 1. Product Vision ও Target User

**Vision:** একটা desktop app যেখানে একটা team অনেকগুলো আলাদা browser profile নিরাপদে, গুছিয়ে, একাধিক device থেকে চালাতে পারে — প্রতিটা profile-এর নিজস্ব session, proxy আর login তথ্য সহ।

| Persona | প্রয়োজন | মূল feature |
|---|---|---|
| Digital agency (১০–৫০ client) | প্রতিটা client-এর ad/social account আলাদা রাখা; staff-দের password না দেখিয়ে access দেওয়া | Group permission, hidden password, audit log |
| E-commerce seller (একাধিক marketplace store) | প্রতিটা store আলাদা session ও দেশ-ভিত্তিক proxy | Profile + proxy + cloud sync |
| Social media manager / freelancer | কয়েকটা client account, যেকোনো PC থেকে | Cloud sync, 2FA (TOTP) |
| QA / Ad verification | বিভিন্ন দেশ/locale থেকে site দেখা | Proxy + locale/timezone consistency, Local API |

**Success metrics (R1-এর ৩ মাস পর):** ৩০-দিনের retention ≥ ৪০%, profile open success rate ≥ ৯৯%, sync conflict/হারানো data = ০, crash-free session ≥ ৯৯.৫%।

---

## 2. Scope

| স্তর | কী আছে | সিদ্ধান্ত |
|---|---|---|
| **Core (R1–R3)** | Profile, isolation, proxy, platform account, cookie import/export, team, RBAC, lock, cloud sync, quota, billing, trash, audit, Local API, extension center | ✅ এই plan-এ |
| **Environment consistency (R2)** | Proxy IP অনুযায়ী timezone/locale/geolocation; OS-kernel-মিল UA + UA-CH; WebRTC leak প্রতিরোধ | ✅ Chromium-এর নিজস্ব CDP emulation API দিয়ে, custom kernel ছাড়া |
| **Deep fingerprint kernel** | Canvas/WebGL/Audio noise, hardware spoof (C++ patched Chromium) | ⏸️ আলাদা R&D track — এই plan-এর বাইরে (§17) |
| **বাদ (Out of scope)** | Synchronizer (একসাথে বহু account-এ mirror action), bulk account creation, CAPTCHA bypass, নির্দিষ্ট platform-এর detection এড়ানোর tuning | ❌ এগুলোর প্রধান ব্যবহার spam/fraud; ToS ও আইনি ঝুঁকি |

---

## 3. Feature তালিকা (Release অনুযায়ী)

### R1 — MVP (≈ ১১ সপ্তাহ)

| Area | Feature |
|---|---|
| Account | Email + OTP signup, login, password reset, logout, device list |
| Profile | Create / edit / clone / delete; batch create (N টা একসাথে); serial number; group; tag; remark; startup URLs; search, filter, sort, pagination |
| Kernel | Chromium stock build-এর নির্দিষ্ট version list; প্রয়োজন হলে download + checksum যাচাই |
| Isolation | প্রতিটা profile-এর আলাদা `--user-data-dir` |
| Launch | Browser **user-এর নিজের PC-তে** (Electron main) খোলা; start page-এ exit IP/location; open/close status |
| Proxy | HTTP/HTTPS/SOCKS5 (auth সহ, local bridge); saved proxy list; bulk import (TXT/CSV); check (IP/geo/latency); Change-IP URL; fail-closed |
| Platform account | Platform, username, password, TOTP secret — encrypted; profile খুললে login page; TOTP code দেখানো/copy |
| Cookie | Import/export (JSON, Netscape) |
| Trash | Soft-delete, ৩০ দিনে restore, তারপর purge |
| Plan/quota | Free plan (5 profile, 1 member); অন্য plan admin-assign (billing R2-এ) |
| Admin | Internal admin panel: user/team দেখা, plan assign, abuse flag |

### R2 — Team & Sync (+ ≈ ৬ সপ্তাহ)

| Area | Feature |
|---|---|
| Team | Team তৈরি, member invite (email link), role (Owner/Admin/Manager/Member), group-ভিত্তিক access |
| Lock | Profile lock + heartbeat; "in use by X" দেখানো; force unlock |
| Cloud sync | Profile data encrypted snapshot → S3; version; যেকোনো device থেকে খোলা |
| Consistency | Proxy IP → timezone/locale/geolocation; UA + UA-CH metadata; WebRTC `disable_non_proxied_udp` |
| Audit | Open/close/edit/delete/export/permission change log; filter; CSV export |
| Billing | Checkout, subscription, upgrade/downgrade, invoice, grace period, expiry |

### R3 — Power features (+ ≈ ৪ সপ্তাহ)

| Area | Feature |
|---|---|
| Local API | `127.0.0.1` HTTP API + API key; profile start/stop → CDP `ws` endpoint (Puppeteer/Selenium/Playwright) |
| Extensions | Team extension center; group-এ assign; profile খোলার সময় load |
| Kernel | Firefox-ভিত্তিক kernel (FlowerBrowser); আরও Chromium version |
| Sharing | Profile transfer (অন্য team), share (read/open-only) |
| Growth | Referral program |
| (পরে) | Basic RPA: step recorder + scheduler (শুধু নিজের profile) |

---

## 4. System Architecture

```mermaid
flowchart TB
  subgraph Desktop["Desktop Client — Electron"]
    R["Renderer: Next.js (static export) UI"]
    M["Main process"]
    M --- KM[Kernel Manager]
    M --- LM[Launch Manager + CDP]
    M --- PB[Proxy Bridge]
    M --- SY[Sync Agent]
    M --- LA[Local API]
    M --- TS[Token Store: safeStorage]
    R <-- "IPC: whitelisted + zod" --> M
  end
  subgraph Server["Backend — Express + PostgreSQL"]
    AU[Auth / Devices]
    TM[Teams / RBAC / Groups]
    PR[Profiles]
    PX[Proxies / Platform accounts]
    LK[Locks]
    QB[Plans / Quota / Billing]
    AL[Audit]
    ST[Sync metadata + presigned URL]
    AD[Admin]
    JB[Jobs: purge, expiry, emails]
  end
  S3[(Object storage: R2/S3)]
  PAY[(Payment provider)]
  MAIL[(Email provider)]
  M -- "HTTPS + Bearer" --> Server
  SY -- "presigned PUT/GET" --> S3
  QB <-- webhook --> PAY
  JB --> MAIL
  LM --> B1[Chromium: Profile A]
  LM --> B2[Chromium: Profile B]
```

### মূল নীতি

1. **Browser চলে client-এ, নিয়ম চলে server-এ।** Quota, permission, lock সবসময় server যাচাই করে; client শুধু পালন করে।
2. **Secret plaintext-এ কোথাও থাকবে না** — DB, log, S3, disk কোথাও না (§10)।
3. **Multi-tenant:** প্রতিটা DB query `teamId` দিয়ে scope করা; repository layer-এ বাধ্যতামূলক।
4. **Fail-closed:** proxy fail → profile খুলবে না; lock পাওয়া না গেলে খুলবে না।
5. **সৎ UI:** যে setting প্রয়োগ হয় না, সেটা UI-তে দেখানো হবে না।

### Technology

| Layer | Tech | মন্তব্য |
|---|---|---|
| Desktop shell | Electron (latest stable) | Fuses, sandbox, contextIsolation |
| Desktop UI | Next.js (`output: "export"`), React, Tailwind, shadcn/ui, Zustand, react-hook-form, zod | Server-side Next feature (cookies(), proxy.ts) ব্যবহার হবে না |
| Browser kernel | Chrome for Testing (stock) [D4] | Kernel Manager দিয়ে download |
| Automation bridge | CDP (`chrome-remote-interface` বা নিজের ছোট client) | Emulation, cookies |
| Proxy bridge | `proxy-chain` | SOCKS5/HTTP auth |
| Backend | Node.js 22 LTS+, Express 5, Prisma 6, PostgreSQL 16, zod, pino | |
| Jobs | `pg-boss` (PostgreSQL-ভিত্তিক queue) | Redis লাগবে না |
| Storage | Cloudflare R2 (S3 API) [D5] | Presigned URL |
| Email | Resend / Amazon SES / Brevo | Gmail SMTP production-এ নয় |
| Payments | Paddle বা SSLCommerz [D2] | Webhook |
| Monitoring | Sentry (desktop + server), uptime monitor | |

---

## 5. Business Logic

### 5.1 Profile open — server-side check (ক্রম অনুযায়ী)

```mermaid
sequenceDiagram
  participant C as Desktop Client
  participant S as Server
  participant K as Chromium
  C->>S: POST /profiles/:id/open {deviceId}
  S->>S: 1. subscription active? (PLAN_EXPIRED)
  S->>S: 2. permission profile.open? (FORBIDDEN)
  S->>S: 3. deletedAt? (PROFILE_DELETED)
  S->>S: 4. lock অন্যের? (PROFILE_IN_USE)
  S->>S: 5. team-এর open count < concurrentLimit? (CONCURRENCY_LIMIT)
  S->>S: lock নাও, audit লিখো
  S-->>C: config + proxy creds (session-only) + sync GET URL + profile key
  C->>C: proxy check → geo
  C->>C: snapshot download → decrypt → user-data-dir
  C->>K: spawn + CDP emulation
  loop প্রতি 20s
    C->>S: POST /profiles/:id/heartbeat
  end
  C->>C: বন্ধ → snapshot encrypt → PUT
  C->>S: POST /profiles/:id/close {snapshotVersion}
```

| Error code | HTTP | UI message |
|---|---|---|
| `PLAN_EXPIRED` | 402 | "আপনার plan-এর মেয়াদ শেষ। Renew করুন।" |
| `FORBIDDEN` | 403 | "এই profile খোলার অনুমতি নেই।" |
| `PROFILE_DELETED` | 410 | "Profile trash-এ আছে।" |
| `PROFILE_IN_USE` | 409 | "{name} {time} থেকে ব্যবহার করছেন।" |
| `CONCURRENCY_LIMIT` | 429 | "একসাথে {n}টা profile খোলা যায়।" |
| `PROXY_FAILED` | (client) | "Proxy কাজ করছে না — profile খোলা হয়নি।" |

### 5.2 Lock ও heartbeat

- `ProfileLock { profileId, userId, deviceId, acquiredAt, expiresAt }`; TTL = **60s**; heartbeat প্রতি **20s**।
- Heartbeat-এ lock নবায়ন; lock না পেলে response `LOCK_LOST` → client browser বন্ধ করে, **sync upload করে না**।
- Client crash → 60s পর lock আপনি মুক্ত।
- Force unlock: Owner/Admin সবসময়; Manager নিজের group-এ। Audit-এ লেখা হয়।
- Atomic: `INSERT ... ON CONFLICT (profileId) DO UPDATE ... WHERE expiresAt < now() OR (userId, deviceId) = (...)` — race-free।

### 5.3 Cloud sync

| বিষয় | নিয়ম |
|---|---|
| কী sync হয় | Cookies (CDP export JSON), Local Storage, IndexedDB, Session/Extension State, Preferences, Bookmarks |
| কী হয় না | Cache, Code Cache, GPUCache, Crashpad, logs |
| Format | tar → zstd → AES-256-GCM (chunked, 4 MiB) |
| Version | Upload-এ `baseVersion`; server-এ current == base হলে N+1 গ্রহণ, নইলে `SYNC_CONFLICT` |
| Retention | Plan অনুযায়ী (Free 1, Base 3, Pro 5, Business 10); পুরনো version purge job মুছে দেয় |
| Cookie portability | Chromium Windows-এ cookie DPAPI দিয়ে encrypt করে (মেশিন-বাঁধা)। তাই cookie আলাদাভাবে CDP `Network.getAllCookies` দিয়ে export, খোলার সময় `Network.setCookies` দিয়ে import [Spike] |
| Upload fail | Local-এ pending রাখা; পরের open-এর আগে retry; lock ছাড়ার আগে ৩ বার চেষ্টা |

### 5.4 Role ও permission

| Permission | Owner | Admin | Manager | Member |
|---|---|---|---|---|
| Billing / plan / team delete | ✅ | ❌ | ❌ | ❌ |
| Member invite/remove, role বদল | ✅ | ✅ | ❌ | ❌ |
| Group create, access assign | ✅ | ✅ | নিজের group | ❌ |
| Profile create/edit/delete | ✅ | ✅ | নিজের group | ⚙️ group setting |
| Profile open | ✅ | ✅ | ✅ | ✅ দেওয়া group |
| Proxy/platform password দেখা | ✅ | ✅ | ⚙️ | ❌ (ব্যবহার করতে পারে) |
| Cookie export | ✅ | ✅ | ⚙️ | ❌ |
| Audit log | ✅ | ✅ | নিজের group | ❌ |
| Force unlock | ✅ | ✅ | নিজের group | ❌ |
| Local API key | ✅ | ✅ | ⚙️ | ❌ |

> **সীমাবদ্ধতা (docs-এ স্পষ্ট লেখা থাকবে):** auto-fill-এর কারণে browser-এ password থাকে, তাই নির্ধারিত member চাইলে DevTools দিয়ে বের করতে পারে। "Hidden password" নিরুৎসাহিত করার ব্যবস্থা, সম্পূর্ণ সুরক্ষা নয়।

### 5.5 Plan ও quota (অনুমান — D6)

| Plan | Profile | Member | একসাথে open | Sync version | Local API | Extension center | দাম/মাস |
|---|---|---|---|---|---|---|---|
| Free | 5 | 1 | 2 | 1 | ❌ | ❌ | 0 |
| Base | 50 | 3 | 10 | 3 | ❌ | ✅ | TBD |
| Pro | 300 | 10 | 50 | 5 | ✅ | ✅ | TBD |
| Business | custom | custom | custom | 10 | ✅ | ✅ | TBD |

| নিয়ম | বিবরণ |
|---|---|
| Profile quota | `active (deletedAt IS NULL) + নতুন ≤ profileLimit`; trash গোনা হয় না |
| Member quota | Pending invite-ও গোনা হয় |
| Downgrade | বাড়তি profile মোছে না → read-only; নতুন create/অতিরিক্ত open বন্ধ |
| Expiry | Day 0–7 grace (সব চলে + banner) → Day 8 থেকে open বন্ধ (data থাকে) → Day 90 purge (Day 60, 80-এ email) |
| Upgrade | সাথে সাথে কার্যকর, prorated |

### 5.6 Trash

- Delete → `deletedAt = now()`, lock থাকলে delete নিষেধ (`PROFILE_IN_USE`)।
- Restore: ৩০ দিনের মধ্যে, quota-য় জায়গা থাকলে।
- Purge job (রোজ): ৩০ দিনের পুরনো → S3 snapshot + PlatformAccount + DB row মুছে, audit লেখে।
- "Empty trash" (Owner/Admin) → সাথে সাথে purge।

### 5.7 Proxy

| বিষয় | নিয়ম |
|---|---|
| Type | `http`, `https`, `socks5` (SSH → R3, যদি চাহিদা থাকে) |
| Check | Client থেকে proxy দিয়ে IP-echo endpoint → exit IP, country, city, timezone, latency; ফল ১০ মিনিট cache |
| Open-এর সময় | Check fail → `PROXY_FAILED`, profile খোলে না (direct fallback নেই) |
| Change-IP URL | User চাপলে GET → ৩ সেকেন্ড পর আবার check |
| Bulk import | TXT: `type://user:pass@host:port`, `host:port`, `host:port:user:pass`; CSV: `name,type,host,port,username,password,changeIpUrl`; dedupe `(teamId,type,host,port,username)`; preview → commit (transaction); লাইন-ভিত্তিক error report |
| Delete | কোনো profile-এ ব্যবহৃত হলে আগে unassign করতে হবে (বা "replace with" অপশন) |

### 5.8 Platform account ও 2FA

- Field: platform (domain), username, password, TOTP secret (Base32) — শেষ দুটো encrypted।
- Profile খুললে প্রথম platform-এর login URL খোলে।
- TOTP code client-এ তৈরি (RFC 6238, 30s) → UI-তে দেখানো + copy; **auto-submit নয়**।
- Auto-fill (R3): শুধু username/password, CDP দিয়ে field-এ বসানো; user নিজে submit করবেন।

### 5.9 Environment consistency (R2)

| Setting | Source | প্রয়োগ |
|---|---|---|
| Timezone | "Based on IP" (proxy geo) / Real / Custom | `Emulation.setTimezoneOverride` |
| Locale / Accept-Language | Based on IP / Custom | `Emulation.setLocaleOverride` + `--lang` + `Network.setUserAgentOverride(acceptLanguage)` |
| Geolocation | Based on IP / Block / Custom | `Emulation.setGeolocationOverride` + permission |
| User-Agent + UA-CH | Kernel version + OS থেকে generate | `Network.setUserAgentOverride` (userAgentMetadata সহ) — kernel-এর আসল version-ই |
| WebRTC | Proxy থাকলে `disable_non_proxied_udp` | `--force-webrtc-ip-handling-policy` |

নিয়ম: UA-এর browser version = চালানো kernel-এর আসল major version; অমিল অনুমোদিত নয়।

### 5.10 Audit log events

`auth.login`, `auth.logout`, `device.revoke`, `profile.create|update|delete|restore|purge|clone|transfer`, `profile.open|close|force_unlock`, `profile.cookie_export|cookie_import`, `proxy.create|update|delete|import`, `secret.view` (password দেখা), `member.invite|remove|role_change`, `group.access_change`, `plan.change`, `apikey.create|revoke`।
Retention: Free 7 দিন, Base 30, Pro 90, Business 365।

---

## 6. Database Schema

Prisma notation (PostgreSQL)। সব `id` = `cuid()`; সব টেবিলে `createdAt`/`updatedAt` (সংক্ষেপে বাদ)।

```prisma
model User {
  id            String   @id
  email         String   @unique
  passwordHash  String?
  isVerified    Boolean  @default(false)
  otpHash       String?
  otpExpiresAt  DateTime?
  otpAttempts   Int      @default(0)
  isAdmin       Boolean  @default(false)      // platform admin (internal)
  memberships   Membership[]
  devices       Device[]
}

model Device {
  id          String   @id
  userId      String
  name        String                          // "Windows 11 · DESKTOP-ABC"
  lastSeenAt  DateTime
  lastIp      String?
  revokedAt   DateTime?
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model RefreshToken {
  id          String   @id
  userId      String
  deviceId    String
  tokenHash   String   @unique                // sha256
  familyId    String                          // reuse detection
  expiresAt   DateTime
  revokedAt   DateTime?
  @@index([userId, deviceId])
}

model Team {
  id          String   @id
  name        String
  ownerId     String
  dekWrapped  Bytes                           // team data key, master key দিয়ে wrap
  subscription Subscription?
  members     Membership[]
  invites     Invite[]
  groups      Group[]
  profiles    Profile[]
}

model Membership {
  teamId  String
  userId  String
  role    String                              // OWNER | ADMIN | MANAGER | MEMBER
  team    Team @relation(fields: [teamId], references: [id], onDelete: Cascade)
  user    User @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@id([teamId, userId])
}

model Invite {
  id         String   @id
  teamId     String
  email      String
  role       String
  tokenHash  String   @unique
  expiresAt  DateTime
  acceptedAt DateTime?
  team       Team     @relation(fields: [teamId], references: [id], onDelete: Cascade)
  @@unique([teamId, email])
}

model Group {
  id      String @id
  teamId  String
  name    String
  access  GroupAccess[]
  team    Team   @relation(fields: [teamId], references: [id], onDelete: Cascade)
  @@unique([teamId, name])
}

model GroupAccess {
  groupId       String
  userId        String
  canOpen       Boolean @default(true)
  canEdit       Boolean @default(false)
  canViewSecret Boolean @default(false)
  canExport     Boolean @default(false)
  @@id([groupId, userId])
}

model Profile {
  id             String    @id
  teamId         String
  groupId        String?
  serial         Int                           // team-এর ভেতরে ক্রমিক নম্বর
  name           String    @default("")
  remark         String    @default("")
  kernel         String    @default("chromium")
  kernelVersion  Int
  os             String                        // windows | mac | linux | android | ios
  osVersion      String
  userAgent      String
  configJson     Json                          // environment settings (versioned, §6.1)
  proxyId        String?
  startUrls      String[]
  createdById    String
  lastOpenedAt   DateTime?
  lastOpenedById String?
  deletedAt      DateTime?
  team           Team      @relation(fields: [teamId], references: [id], onDelete: Cascade)
  platforms      PlatformAccount[]
  tags           ProfileTag[]
  snapshots      SyncSnapshot[]
  @@unique([teamId, serial])
  @@index([teamId, deletedAt])
  @@index([teamId, groupId])
}

model Tag        { id String @id; teamId String; name String; color String?; @@unique([teamId, name]) }
model ProfileTag { profileId String; tagId String; @@id([profileId, tagId]) }

model Proxy {
  id           String   @id
  teamId       String
  name         String
  type         String                          // http | https | socks5
  host         String
  port         Int
  username     String?
  passwordEnc  Bytes?
  changeIpUrl  String?
  lastCheck    Json?                           // {ok, ip, country, city, tz, latencyMs, at}
  @@unique([teamId, type, host, port, username])
}

model PlatformAccount {
  id             String  @id
  profileId      String
  platform       String                        // domain
  username       String  @default("")
  passwordEnc    Bytes?
  totpSecretEnc  Bytes?
  order          Int     @default(0)
  profile        Profile @relation(fields: [profileId], references: [id], onDelete: Cascade)
}

model ProfileLock {
  profileId   String   @id
  userId      String
  deviceId    String
  acquiredAt  DateTime
  expiresAt   DateTime
  @@index([expiresAt])
}

model SyncSnapshot {
  id           String   @id
  profileId    String
  version      Int
  s3Key        String
  sizeBytes    BigInt
  sha256       String
  createdById  String
  profile      Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  @@unique([profileId, version])
}

model Plan {
  id              String  @id                  // free | base | pro | business
  name            String
  profileLimit    Int
  memberLimit     Int
  concurrentLimit Int
  syncVersions    Int
  auditDays       Int
  localApi        Boolean
  extensions      Boolean
  priceMonthly    Int                          // minor unit
}

model Subscription {
  teamId            String   @id
  planId            String
  status            String                     // ACTIVE | GRACE | EXPIRED | CANCELED
  currentPeriodEnd  DateTime
  provider          String?                    // paddle | sslcommerz | manual
  providerRef       String?
  customLimits      Json?                      // Business plan override
}

model AuditLog {
  id          BigInt   @id @default(autoincrement())
  teamId      String
  userId      String?
  deviceId    String?
  action      String
  targetType  String
  targetId    String?
  ip          String?
  meta        Json
  createdAt   DateTime @default(now())
  @@index([teamId, createdAt])
  @@index([teamId, targetType, targetId])
}

model ApiKey {
  id          String   @id
  teamId      String
  userId      String
  name        String
  keyHash     String   @unique
  lastUsedAt  DateTime?
  revokedAt   DateTime?
}

model Extension      { id String @id; teamId String; name String; version String; s3Key String; sha256 String }
model ExtensionGroup { extensionId String; groupId String; @@id([extensionId, groupId]) }
```

### 6.1 `Profile.configJson` (schemaVersion 1)

```json
{
  "schemaVersion": 1,
  "timezone":    { "mode": "ip" },
  "locale":      { "mode": "ip" },
  "geolocation": { "mode": "ip", "permission": "ask" },
  "webrtc":      { "mode": "proxy_only" },
  "screen":      { "mode": "real" },
  "launchArgs":  []
}
```

`mode` মান: `ip` | `real` | `custom` (+ `value`) | `block` (geolocation)। নতুন option = নতুন `schemaVersion` + client-side migration function।

---

## 7. API Specification

Base: `https://api.<domain>/v1` · Auth: `Authorization: Bearer <accessToken>` · Team scope: `X-Team-Id` header · Body/response JSON · Error: `{ "error": { "code": "PROFILE_IN_USE", "message": "...", "details": {} } }`।

### Auth & devices

| Method | Path | Body | Response | Notes |
|---|---|---|---|---|
| POST | `/auth/otp` | `{email, purpose: signup|reset}` | `204` | Rate: ৩/ঘণ্টা/email, ১০/১৫মিনিট/IP |
| POST | `/auth/signup` | `{email, otp, password, deviceName}` | `{accessToken, refreshToken, user, deviceId}` | OTP ৫ বার ভুল → lock |
| POST | `/auth/login` | `{email, password, deviceName}` | same | Generic error `INVALID_CREDENTIALS` |
| POST | `/auth/refresh` | `{refreshToken, deviceId}` | `{accessToken, refreshToken}` | Rotation; reuse → family revoke |
| POST | `/auth/logout` | `{refreshToken}` | `204` | |
| POST | `/auth/password/reset` | `{email, otp, newPassword}` | `204` | সব device logout |
| GET | `/me` | — | `{user, memberships[]}` | |
| GET | `/me/devices` | — | `Device[]` | |
| DELETE | `/me/devices/:id` | — | `204` | Token revoke |

### Teams, members, groups

| Method | Path | Permission |
|---|---|---|
| POST | `/teams` | যেকোনো user (signup-এ auto) |
| GET/PATCH | `/teams/current` | Owner/Admin (PATCH) |
| GET | `/teams/current/members` | Owner/Admin/Manager |
| POST | `/teams/current/invites` `{email, role}` | Owner/Admin |
| POST | `/invites/:token/accept` | Invited user |
| PATCH/DELETE | `/teams/current/members/:userId` | Owner/Admin |
| GET/POST | `/groups` | read: সবাই (নিজেরগুলো) · create: Owner/Admin/Manager |
| PATCH/DELETE | `/groups/:id` | same |
| PUT | `/groups/:id/access` `[{userId, canOpen, canEdit, canViewSecret, canExport}]` | Owner/Admin/Manager(own) |

### Profiles

| Method | Path | Notes |
|---|---|---|
| GET | `/profiles?groupId&tag&q&status&sort&cursor&limit` | Cursor pagination; lock status সহ |
| POST | `/profiles` | Single create; quota check |
| POST | `/profiles/batch` `{count, template}` | ≤ ১০০/request |
| GET | `/profiles/:id` | Secret ছাড়া |
| PATCH | `/profiles/:id` | Lock থাকলে `PROFILE_IN_USE` |
| POST | `/profiles/:id/clone` | Config + platforms (secret সহ, permission থাকলে) |
| DELETE | `/profiles/:id` | Soft delete |
| POST | `/profiles/:id/restore` | Quota check |
| DELETE | `/trash` | Empty trash (Owner/Admin) |
| POST | `/profiles/bulk` `{ids[], action: move|tag|untag|delete|setProxy, ...}` | |
| POST | `/profiles/:id/open` `{deviceId}` | §5.1; response: `{config, proxy, platforms, sync: {getUrl, version}, profileKey}` |
| POST | `/profiles/:id/heartbeat` | `{ok}` / `LOCK_LOST` |
| POST | `/profiles/:id/close` `{snapshotVersion?}` | Lock release |
| POST | `/profiles/:id/sync/upload-url` `{baseVersion, sizeBytes, sha256}` | Presigned PUT; `SYNC_CONFLICT` |
| POST | `/profiles/:id/sync/commit` `{version, s3Key, sha256}` | |
| POST | `/profiles/:id/force-unlock` | Owner/Admin/Manager |
| GET | `/profiles/:id/secrets` | `canViewSecret`; audit `secret.view` |

### Proxies

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/proxies` | |
| PATCH/DELETE | `/proxies/:id` | Delete: ব্যবহৃত হলে `PROXY_IN_USE` (বা `?replaceWith=`) |
| POST | `/proxies/import/preview` `{text, format}` | `{valid[], duplicates[], invalid[{line, reason}]}` |
| POST | `/proxies/import/commit` `{previewId}` | Transaction |
| POST | `/proxies/:id/check-result` `{ok, ip, country, city, tz, latencyMs}` | Check client করে, ফল server-এ রাখে |

### Billing, admin, misc

| Method | Path | Notes |
|---|---|---|
| GET | `/plans` | Public |
| POST | `/billing/checkout` `{planId}` | Owner |
| POST | `/billing/webhook` | Provider signature verify; idempotent |
| GET | `/billing/subscription` · `/billing/invoices` | Owner |
| GET | `/audit?action&userId&from&to&cursor` | Plan-এর retention অনুযায়ী |
| GET/POST/DELETE | `/api-keys` | R3 |
| GET/POST/DELETE | `/extensions`, PUT `/extensions/:id/groups` | R3 |
| GET | `/kernels/manifest` | Signed manifest: version, url, sha256 |
| `/admin/*` | users, teams, plan assign, abuse flag | `isAdmin` only; আলাদা rate limit |

### Local API (R3, desktop — `http://127.0.0.1:<port>`)

| Method | Path | Response |
|---|---|---|
| GET | `/status` | `{version, loggedIn}` |
| GET | `/profiles?groupId` | Server proxy করা list |
| POST | `/profiles/:id/start` `{headless?: false}` | `{wsEndpoint, debugPort}` |
| POST | `/profiles/:id/stop` | `{ok}` |
| GET | `/profiles/active` | চলমান profile |

Auth: `X-Api-Key`; শুধু loopback-এ bind; Origin header থাকলে reject (browser থেকে CSRF আটকাতে)।

---

## 8. Desktop Client (Electron) Design

### Main process modules

| Module | দায়িত্ব |
|---|---|
| `auth/token-store` | Refresh token `safeStorage`-এ; access token memory-তে; auto refresh |
| `api/client` | Server HTTP client (Bearer, retry, error mapping) |
| `kernel/manager` | Manifest fetch (signature যাচাই) → download → sha256 → unzip → `%APPDATA%/<app>/kernels/<ver>` |
| `launch/manager` | Open flow (§5.1), spawn, CDP connect, emulation, heartbeat, exit handling |
| `proxy/bridge` | `proxy-chain` local tunnel (auth/SOCKS5), proxy check |
| `sync/agent` | Snapshot (tar+zstd+GCM), cookie export/import (CDP), upload/download, pending queue |
| `local-api/server` | R3 |
| `ipc/router` | Whitelisted channel + zod + sender check |
| `security` | Fuses, CSP, navigation guard, single instance lock |
| `logging` | Rotating log, secret redaction |

### Local file layout

```
%APPDATA%/<app>/
├── kernels/<version>/...           # Chromium binary
├── profiles/<profileId>/           # user-data-dir (চলার সময়)
├── sync-pending/<profileId>.snap   # upload বাকি থাকলে (encrypted)
├── logs/
└── config.json                     # non-secret settings
```

### IPC channels (উদাহরণ)

`auth:login`, `auth:logout`, `auth:status`, `profiles:open`, `profiles:close`, `profiles:active`, `proxy:check`, `cookies:import`, `cookies:export`, `kernel:list`, `kernel:download`, `app:version`। Event: `profile:status`, `kernel:progress`, `sync:progress`।

### Launch flags (Chromium)

`--user-data-dir=<dir>` · `--proxy-server=<bridge>` · `--remote-debugging-port=0` (port file পড়ে) · `--no-first-run` · `--no-default-browser-check` · `--lang=<locale>` · `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` · start page URL।

---

## 9. UI / Page Plan

| Page | মূল component | State |
|---|---|---|
| Login / Signup / Reset | Email+OTP form, password | Loading, OTP resend timer, error |
| Profiles (home) | Table: serial, name, group, tags, proxy (country flag + IP), platform, last opened, status (Idle / Open by me / In use by X), Open/Close button; toolbar: search, filter, bulk actions, "New", "Batch create" | Empty state ("প্রথম profile বানান"), skeleton |
| New / Edit profile | Tabs: General (name, group, kernel, OS, UA, tags, remark, start URLs) · Proxy · Platform · Environment (R2) · Advanced | Unsaved-changes guard |
| Proxies | Table + Add + Import (preview dialog) + Check all | Import error report |
| Groups | List + access matrix (member × permission) | |
| Team (R2) | Members, invites, roles | |
| Trash | Deleted profiles, days left, Restore, Empty | |
| Audit (R2) | Filterable table, CSV export | |
| Billing (R2) | Current plan, usage bars (profile/member/open), upgrade, invoices | Grace/expired banner |
| Settings | Kernel versions (download/remove), language, theme, devices, Local API keys (R3), about/updates | |
| Admin (web, internal) | Users, teams, plan assign, abuse flags | |

Design নিয়ম: কম রং, পরিষ্কার typography, প্রতিটা action-এর loading/error/empty state, keyboard shortcut (Ctrl+N new, Ctrl+F search)।

---

## 10. Security Plan

| বিষয় | সিদ্ধান্ত |
|---|---|
| Secret at rest | Envelope encryption: master key (env/KMS) → team DEK (`Team.dekWrapped`) → AES-256-GCM দিয়ে `*Enc` field। DB dump চুরিতে password পড়া যাবে না |
| Sync data | Client-side encryption; profile key = HKDF(team DEK, profileId); key শুধু open session-এ client-এ পাঠানো, disk-এ রাখা হয় না |
| Password | bcrypt (cost 12) বা argon2id |
| OTP | 6 digit, `crypto.randomInt`, hash করে রাখা, ৫ মিনিট মেয়াদ, ৫ বার ভুল → lock, একবার ব্যবহার |
| Token | Access 15m (JWT, `kid` সহ); refresh 30d, device-ভিত্তিক, rotation, reuse detection; device revoke |
| Multi-tenant | Repository-তে `teamId` বাধ্যতামূলক; প্রতিটা endpoint-এর cross-team access test |
| Input | zod সব endpoint-এ; body size limit; pagination limit |
| Rate limit | Auth ও OTP কড়া; general per-user + per-IP |
| Desktop | contextIsolation, sandbox, nodeIntegration off, whitelisted IPC, CSP, fuses (`RunAsNode` off, `EnableNodeOptionsEnvironmentVariable` off, `EnableNodeCliInspectArguments` off, `OnlyLoadAppFromAsar` on, ASAR integrity on) |
| Kernel | Signed manifest + sha256 |
| Log | Secret redaction (password, token, cookie, `user:pass@`) |
| Webhook | Signature verify, idempotency key |
| Abuse | ToS-এ নিষিদ্ধ ব্যবহার (fraud, spam, অন্যের/চুরি করা account); report form; admin abuse flag → team suspend |
| Backup | PostgreSQL daily backup + PITR; R2 bucket versioning |

---

## 11. বর্তমান Codebase থেকে Migration

| অংশ | সিদ্ধান্ত | কাজ |
|---|---|---|
| Auth (OTP, JWT, refresh rotation) | ♻️ রাখা + উন্নত | Bearer token, Device, hashed OTP/refresh, reset flow |
| Cookie-ভিত্তিক auth, `src/proxy.ts`, `app/page.tsx`-এর `cookies()` | ❌ সরানো | Static export-এর জন্য client-side guard |
| Profile form (General/Proxy/Platform) | ♻️ refactor | Store reset, validation, configJson |
| FingerprintSection (১৪৩০ লাইন) | ♻️ ছোট করা | শুধু §5.9-এর option; বাকি সরানো |
| `browser.service.ts` | ♻️ Electron main-এ সরানো | Launch Manager |
| Proxy check (server-side) | ♻️ client-side-এ | Server শুধু ফল রাখে |
| Profiles page | ♻️ | Lock status, pagination, bulk |
| Prisma schema (user-ভিত্তিক) | ♻️ নতুন migration | Team-ভিত্তিক (§6); পুরনো data migrate script |
| `startPageTemplate`, ad-hoc HTML | ♻️ | Escaped template, local file |
| "AdsPower" নাম/logo, Lorem ipsum, "Create Next App" | ❌ | D1 |
| `dist/electron` git-এ | ❌ | `.gitignore` |
| Repo structure | ♻️ | Monorepo: `apps/desktop`, `apps/server`, `packages/shared` (zod schema, types, error codes) |

---

## 12. User Stories ও Backlog

Priority: **P0** critical · **P1** high · **P2** medium · **P3** low। Est = আনুমানিক ঘণ্টা।

### Epic: Foundation (FND)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| FND-01 | Monorepo + shared package (zod schema, error codes) | P0 | 8 | Desktop ও server একই schema import করে; CI-তে build |
| FND-02 | Next.js static export + client-side route guard | P0 | 8 | Packaged app-এ সব page লোড হয়; logout অবস্থায় dashboard-এ গেলে login-এ যায় |
| FND-03 | Desktop security baseline (fuses, CSP, IPC router, single instance) | P0 | 10 | Security test suite সবুজ |
| FND-04 | Server baseline (zod, error format, pino, rate limit, helmet, 404) | P0 | 6 | সব error §7-এর format-এ |
| FND-05 | CI (lint, typecheck, test, build installer) | P0 | 8 | PR-এ সব check |
| FND-06 | Sentry (desktop + server) | P1 | 4 | Crash report আসে, secret ছাড়া |

### Epic: Auth (AUTH)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| AUTH-01 | Signup (OTP) — Bearer token + device | P0 | 10 | OTP hash, ৫ বার ভুল → lock, signup-এর পর সরাসরি dashboard |
| AUTH-02 | Login + token store (safeStorage) + auto refresh | P0 | 10 | App restart-এর পর logged in থাকে; refresh reuse → সব token বাতিল |
| AUTH-03 | Password reset | P0 | 5 | Reset-এর পর সব device logout |
| AUTH-04 | Device list + revoke | P1 | 5 | Revoke করা device পরের request-এ logout |
| AUTH-05 | Production email provider | P0 | 3 | OTP email ≤ ৩০ সেকেন্ডে, SPF/DKIM সহ |

### Epic: Kernel & Launch (LCH)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| LCH-01 | Kernel manifest + download + sha256 + progress | P0 | 12 | ভুল hash-এ install হয় না; progress UI |
| LCH-02 | Launch Manager: spawn, user-data-dir, CDP connect, exit detect | P0 | 16 | User নিজে browser বন্ধ করলে status Idle হয় |
| LCH-03 | Proxy bridge (HTTP/HTTPS/SOCKS5 + auth) + fail-closed | P0 | 12 | তিন type-এ exit IP = proxy IP; proxy বন্ধ থাকলে profile খোলে না |
| LCH-04 | Start page (exit IP, country, profile info, escaped) | P1 | 4 | XSS test pass |
| LCH-05 | Open/close status UI + error message (§5.1 table) | P0 | 6 | প্রতিটা error code-এর সঠিক message |

### Epic: Profiles (PRF)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| PRF-01 | Profile create/edit (General tab) + serial | P0 | 12 | Quota check; serial team-এ unique ও ক্রমিক |
| PRF-02 | List: search, filter (group/tag/status), sort, cursor pagination | P0 | 12 | ১০,০০০ profile-এ list ≤ ৩০০ms (server) |
| PRF-03 | Group + tag CRUD | P0 | 8 | |
| PRF-04 | Clone + batch create (≤ ১০০) | P1 | 8 | Quota ছাড়ালে পুরো batch reject |
| PRF-05 | Bulk actions (move, tag, proxy, delete) | P1 | 8 | |
| PRF-06 | Trash: soft delete, restore, empty, purge job | P0 | 8 | ৩০ দিন পর purge; lock থাকলে delete নিষেধ |
| PRF-07 | Startup URLs | P1 | 3 | |

### Epic: Proxy (PRX)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| PRX-01 | Proxy CRUD (encrypted password) | P0 | 8 | DB-তে plaintext নেই (test) |
| PRX-02 | Bulk import preview/commit | P0 | 10 | §5.7-এর format; লাইন-ভিত্তিক error; ১০,০০০ লাইন ≤ ৩s |
| PRX-03 | Proxy check (client) + result store + country flag | P0 | 6 | |
| PRX-04 | Change-IP URL | P2 | 3 | |
| PRX-05 | Assign proxy to profile(s) | P0 | 4 | |

### Epic: Platform & Cookies (PLT)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| PLT-01 | Platform account CRUD (encrypted password + TOTP) | P0 | 8 | |
| PLT-02 | TOTP code display + copy | P1 | 4 | RFC 6238 test vector pass |
| PLT-03 | Cookie import/export (JSON, Netscape) via CDP | P0 | 10 | Import-এর পর site logged in; export permission-নিয়ন্ত্রিত + audit |
| PLT-04 | Auto-fill username/password (R3) | P2 | 8 | Submit করে না |

### Epic: Plans & Admin (PLN)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| PLN-01 | Plan table + quota enforcement (profile/member/concurrent) | P0 | 8 | সব limit server-side enforce |
| PLN-02 | Internal admin panel (user/team, plan assign, suspend) | P0 | 12 | `isAdmin` ছাড়া access নেই |
| PLN-03 | Billing checkout + webhook + subscription states | P1 (R2) | 20 | Idempotent webhook; grace/expiry §5.5 অনুযায়ী |
| PLN-04 | Usage bars + upgrade prompt | P1 (R2) | 4 | |

### Epic: Team (TEAM) — R2

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| TEAM-01 | Invite by email + accept | P0 | 10 | Token ৭ দিন মেয়াদ, একবার ব্যবহার |
| TEAM-02 | Roles + permission middleware (§5.4) | P0 | 12 | Permission matrix-এর প্রতিটা ঘরের test |
| TEAM-03 | Group access matrix UI | P0 | 8 | |
| TEAM-04 | Hidden secrets + `secret.view` audit | P1 | 4 | |
| TEAM-05 | Cross-team isolation test suite | P0 | 8 | অন্য team-এর resource-এ সব endpoint 404 |

### Epic: Lock & Sync (SYNC) — R2

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| SYNC-01 | Atomic lock + heartbeat + LOCK_LOST | P0 | 10 | দুই device-এ race test: ঠিক একটাই lock পায় |
| SYNC-02 | Force unlock | P1 | 3 | |
| SYNC-03 | Snapshot create (tar+zstd+GCM) + cookie CDP export | P0 | 16 | Tamper করা snapshot reject |
| SYNC-04 | Upload (presigned) + commit + version conflict | P0 | 10 | `SYNC_CONFLICT` সঠিক |
| SYNC-05 | Download + restore + cookie import | P0 | 10 | Device A-তে login → Device B-তে logged in [Spike] |
| SYNC-06 | Pending upload queue + retry | P1 | 6 | Network বন্ধ থাকলে data হারায় না |
| SYNC-07 | Version retention purge job | P2 | 3 | |

### Epic: Environment (ENV) — R2

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| ENV-01 | Proxy geo → timezone/locale/geolocation (CDP) | P0 | 10 | Test page-এ `Intl` timezone ও `navigator.language` proxy দেশের সাথে মেলে |
| ENV-02 | UA + UA-CH metadata (kernel version-মিল) | P0 | 6 | `navigator.userAgentData` ও UA string-এর version এক |
| ENV-03 | WebRTC policy | P0 | 3 | WebRTC leak test page-এ শুধু proxy IP |
| ENV-04 | configJson schema + migration + Environment tab UI | P0 | 8 | পুরনো fingerprint UI সরানো |

### Epic: Audit (AUD) — R2

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| AUD-01 | Audit write (§5.10 events) | P0 | 6 | |
| AUD-02 | Audit UI + filter + CSV + retention job | P1 | 8 | |

### Epic: Power (PWR) — R3

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| PWR-01 | API key management | P1 | 4 | Key একবারই দেখানো, hash রাখা |
| PWR-02 | Local API server (§7) | P1 | 12 | Puppeteer `connect({browserWSEndpoint})` কাজ করে; Origin থাকলে reject |
| PWR-03 | Extension center + group assign + load at launch | P1 | 14 | |
| PWR-04 | Firefox kernel | P2 | 24 | |
| PWR-05 | Profile transfer/share | P2 | 10 | |
| PWR-06 | Referral | P3 | 8 | |

### Epic: Release (REL)

| ID | Story | Pri | Est | Acceptance criteria |
|---|---|---|---|---|
| REL-01 | Electron Builder NSIS installer + icon + fuses | P0 | 8 | পরিষ্কার Windows 11 VM-এ install ও চলে |
| REL-02 | Code signing (OV বা Azure Trusted Signing) | P1 | 6 | SmartScreen warning নেই (reputation পরে) |
| REL-03 | Auto-update (electron-updater, signed) | P1 | 8 | Staged rollout |
| REL-04 | macOS build (যদি চাহিদা থাকে) | P3 | 16 | |

**মোট আনুমানিক:** R1 ≈ ৩৩০ ঘণ্টা · R2 ≈ ২১০ ঘণ্টা · R3 ≈ ১৩০ ঘণ্টা (story-কাজ; review/QA/bug আলাদা)।

---

## 13. Roadmap

২ জন developer, ২-সপ্তাহের sprint। ১ জন হলে সময় ≈ ১.৭×।

| Sprint | সপ্তাহ | কাজ | Exit criteria |
|---|---|---|---|
| **S0** | 1 | Spikes: (১) Electron main থেকে Chromium + CDP emulation, (২) Chrome for Testing download/license, (৩) cross-machine cookie restore via CDP, (৪) Next static export + Bearer auth | লিখিত ADR, সব [Spike] উত্তরিত |
| **S1** | 2–3 | FND-01..05, AUTH-01/02/05, নতুন schema + data migration | Packaged app-এ signup → login → empty dashboard |
| **S2** | 4–5 | LCH-01..05, PRX-01/03/05 | নিজের PC-তে profile proxy সহ খোলে, status ঠিক |
| **S3** | 6–7 | PRF-01..07, PRX-02/04, PLT-01/02 | Profile ও proxy পুরো ব্যবহারযোগ্য |
| **S4** | 8–9 | PLT-03, PLN-01/02, AUTH-03/04, FND-06, REL-01 | **R1 internal beta** |
| **S5** | 10–11 | QA, bug fix, REL-02, docs, beta users | **R1 release** |
| **S6** | 12–13 | TEAM-01..05, AUD-01 | Team mode |
| **S7** | 14–15 | SYNC-01..07 | Multi-device |
| **S8** | 16–17 | ENV-01..04, PLN-03/04, AUD-02, REL-03 | **R2 release** |
| **S9** | 18–19 | PWR-01..03 | Local API, extensions |
| **S10** | 20–21 | PWR-04..06, QA | **R3 release** |

Buffer: প্রতিটা release-এর আগে ১ সপ্তাহ (উপরের সময়ে অন্তর্ভুক্ত নয়) → বাস্তবসম্মত মোট ≈ **২৪ সপ্তাহ**।

---

## 14. Testing Strategy

| Layer | Tool | কী test হয় | কখন |
|---|---|---|---|
| Unit | Vitest | Validator, proxy parser, TOTP, crypto (GCM, envelope), quota/permission logic, configJson migration | প্রতি commit |
| API integration | Vitest + Supertest + test PostgreSQL (Docker) | প্রতিটা endpoint: happy path, permission matrix, cross-team isolation, quota, error code | প্রতি PR |
| Concurrency | Vitest | Lock race (২০টা parallel open), sync version conflict, webhook idempotency | প্রতি PR |
| Desktop integration | Vitest + real Electron | IPC validation, token store, kernel sha256, proxy bridge (local test proxy server), snapshot round-trip | প্রতি PR |
| E2E | Playwright (`_electron`) | Signup → profile create → open (local fixture site) → close; proxy import; team invite; sync A→B (দুই app instance, আলাদা userData) | প্রতি PR (Windows runner) / nightly |
| Security | Custom suite + `npm audit` + ZAP baseline (server) | Plaintext secret grep (DB/log/S3), IPC fuzz, XSS (start page, names), CSRF on Local API, JWT tamper, rate limit | প্রতি PR / release |
| Performance | k6 (server), custom script (desktop) | `/profiles` list ১০k profile, open p95, ২০টা একসাথে open-এ RAM/CPU | প্রতি release |
| Manual | Checklist | পরিষ্কার VM-এ install, upgrade, uninstall; বাস্তব site-এ নিজের test account দিয়ে login + sync | প্রতি release |

নীতি: automated test শুধু local fixture site ও test proxy ব্যবহার করবে; বাস্তব platform-এর account automated test-এ নয়।

---

## 15. Deployment ও Infrastructure

```mermaid
flowchart LR
  U[Desktop clients] -->|HTTPS| CF[Cloudflare DNS/WAF]
  CF --> API[API server: Docker on VPS<br/>Node + Express]
  API --> PG[(Managed PostgreSQL<br/>daily backup + PITR)]
  API --> R2[(Cloudflare R2<br/>snapshots, extensions, kernels manifest)]
  API --> MAIL[Email provider]
  PAY[Payment provider] -->|webhook| API
  GH[GitHub Actions] -->|build & push image| API
  GH -->|signed installer| REL[Release storage / update feed]
```

| বিষয় | সিদ্ধান্ত |
|---|---|
| Environments | `dev` (local Docker), `staging` (ছোট VPS), `prod` |
| Server | Docker image; ১টা VPS (2 vCPU/4GB) শুরুতে; পরে load balancer + ২টা instance |
| Database | Managed PostgreSQL (Neon / Supabase / DigitalOcean); migration `prisma migrate deploy` CI-তে, deploy-এর আগে |
| Storage | R2 bucket: `snapshots/`, `extensions/`, `kernels/` (manifest); lifecycle rule; versioning চালু |
| Secrets | Server env (Doppler/1Password/hosting secret store); master key আলাদা, rotate-যোগ্য |
| CI/CD | GitHub Actions: PR → lint/type/test; main → staging deploy; tag → prod deploy + installer build + sign + publish update feed |
| Desktop release | NSIS installer; `electron-updater` feed (R2/GitHub Releases); staged rollout ১০% → ১০০% |
| Monitoring | Sentry, uptime monitor, PostgreSQL slow query log, R2 usage alert |
| Backup/DR | DB PITR ৭ দিন + দৈনিক dump ৩০ দিন; restore drill মাসে একবার; RPO ≤ ১ ঘণ্টা, RTO ≤ ৪ ঘণ্টা |

---

## 16. Cost Estimate

(আনুমানিক, মাসিক, USD — দাম যাচাই করে নিতে হবে)

| খাত | শুরুতে (≤ ১০০ team) | বৃদ্ধি পেলে (≈ ১,০০০ team) |
|---|---|---|
| VPS (API) | $10–25 | $80–150 (২–৩ instance) |
| Managed PostgreSQL | $0–25 | $50–150 |
| Cloudflare R2 (≈ $0.015/GB-মাস, egress ফ্রি) | $1–5 (≤ ৩০০ GB) | $30–75 (২–৫ TB) |
| Email (transactional) | $0–20 | $20–50 |
| Sentry | $0–26 | $26–80 |
| Code signing | ≈ $10 (Azure Trusted Signing) বা $200–500/বছর (OV cert) | same |
| Payment fee | বিক্রির ≈ ৫% (Paddle) / ২–৩% (স্থানীয়) | same |
| **মোট (fee বাদে)** | **≈ $25–110** | **≈ $220–550** |

Snapshot size অনুমান: প্রতি profile ২০–১০০ MB (cache বাদে); ৫ version × ১,০০০ profile × ৫০ MB ≈ ২৫০ GB।

---

## 17. Risks

| # | ঝুঁকি | সম্ভাবনা | প্রভাব | Mitigation |
|---|---|---|---|---|
| R1 | Platform ToS (যেমন Facebook এক ব্যক্তির একাধিক personal account নিষেধ করে) → customer account ban | উচ্চ | উচ্চ | বৈধ use-case-এ marketing; ToS + abuse policy; প্রতিশ্রুতি নয় যে account ban হবে না |
| R2 | Payment provider "antidetect/multi-account" category-কে high-risk মনে করা | মাঝারি | উচ্চ | আগেই policy যাচাই (D2); বিকল্প provider |
| R3 | Custom kernel ছাড়া "AdsPower-সমান" প্রত্যাশা | উচ্চ | মাঝারি | Positioning: team, sync, proxy, organization, security |
| R4 | Cross-machine cookie restore কাজ না করা | মাঝারি | উচ্চ | S0 spike; fallback: "অন্য device-এ আবার login" |
| R5 | Chromium/kernel update রক্ষণাবেক্ষণ | মাঝারি | মাঝারি | Stock build; মাসিক manifest update; পুরনো version deprecate নীতি |
| R6 | Multi-tenant data leak | কম | গুরুতর | TEAM-05 suite, code review checklist |
| R7 | Sync data হারানো/নষ্ট | কম | উচ্চ | Version retention, sha256, pending queue, R2 versioning |
| R8 | Scope creep (RPA, synchronizer, kernel) | উচ্চ | উচ্চ | §2-এর scope; নতুন feature = নতুন story + priority |
| R9 | Lock-এর কারণে অফলাইনে profile খোলা যায় না | মাঝারি | মাঝারি | Offline mode পরে (P3) বিবেচনা; স্পষ্ট error |

### Deep fingerprint kernel (এই plan-এর বাইরে)

Chromium fork + C++ patch + build farm + প্রতি ৪ সপ্তাহে rebase + ≥ ১ জন full-time বিশেষজ্ঞ; খরচ ≈ বছরে এক senior developer + CI infrastructure। শুরু করার আগে লাগবে: স্পষ্ট বৈধ use-case, আইনি পরামর্শ, আর আলাদা সিদ্ধান্ত। নির্দিষ্ট কোনো platform-এর detection এড়ানোর tuning এই প্রজেক্টের অংশ হবে না।

---

## 18. Definition of Done ও Working Rules

**একটা story "Done" তখনই:**

1. Acceptance criteria পূরণ।
2. Unit + integration test লেখা ও pass; প্রযোজ্য হলে E2E।
3. Lint + typecheck pass।
4. Security checklist: input validation, permission check, `teamId` scope, secret redaction, audit event।
5. Error/loading/empty state UI-তে আছে।
6. Docs (এই ফাইল বা API reference) আপডেট।
7. Code review approved; ছোট, অর্থবহ commit।

**Working rules:**

- একসাথে একটা story; সম্পর্কহীন পরিবর্তন একই PR-এ নয়।
- Schema পরিবর্তন = migration (কখনো `migrate dev` production DB-তে নয়)।
- Secret কখনো commit নয়; `.env.example` রাখা।
- Architecture বদলালে আগে ADR লেখা ও অনুমোদন।
- যে setting প্রয়োগ হয় না, সেটা UI-তে দেখানো যাবে না।

---

## 19. Glossary

| শব্দ | অর্থ |
|---|---|
| Profile | একটা আলাদা browser পরিবেশ — নিজস্ব user-data-dir, proxy, config, platform account |
| Kernel | Profile চালানো Chromium (বা Firefox) build-এর নির্দিষ্ট version |
| user-data-dir | Chromium-এর profile data folder (cookie, storage ইত্যাদি) |
| CDP | Chrome DevTools Protocol — browser নিয়ন্ত্রণ/emulation API |
| Lock | এক সময়ে একটা profile শুধু এক device-এ খোলা থাকার নিয়ম |
| Snapshot | Cloud sync-এর জন্য profile data-র encrypted archive |
| DEK | Data Encryption Key — team-ভিত্তিক key যা secret encrypt করে |
| Envelope encryption | Data key দিয়ে data, master key দিয়ে data key encrypt করার পদ্ধতি |
| Fail-closed | কোনো নিরাপত্তা শর্ত পূরণ না হলে কাজটাই বন্ধ (যেমন proxy না চললে profile খুলবে না) |
| Team | Billing ও data-র মালিকানার একক; member, group, profile এর অধীনে |
