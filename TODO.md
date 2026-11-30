# DiceLogin — বাকি কাজ

> শেষ আপডেট: 2026-11-30 · বিস্তারিত পরিকল্পনা: [PROJECT_PLAN.md](PROJECT_PLAN.md) · Design: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
> Priority: 🔴 জরুরি · 🟠 উচ্চ · 🟡 মাঝারি · 🟢 পরে

---

## ✅ যা হয়ে গেছে (সংক্ষেপে)

- DiceLogin brand: logo, icon, light / dark / system theme, design system
- Login page (Remember email + password — Windows-এ encrypted)
- Overview, Profiles (search, filter, Open/Stop, edit, delete), New / Edit profile
- DiceCore (Chromium) — browser user-এর নিজের PC-তে খোলে (Electron launcher)
- Proxy (HTTP / HTTPS / SOCKS5, quick paste, test connection), WebRTC ও ভাষা setting
- Auth security: hashed OTP ও refresh token, OTP lock, rate limit
- Proxy / account password ও 2FA secret DB-তে encrypted
- Windows installer (`pnpm dist` → `apps/desktop/release/DiceLogin-Setup-0.1.0.exe`)

---

## 🔴 জরুরি

- [ ] **`DATA_ENCRYPTION_KEY`-এর backup** — `apps/api/.env`-এর key password manager-এ রাখা। হারালে সব saved password পড়া যাবে না।
- [ ] **Backend server-এ deploy** — এখন শুধু `localhost:5000`-এ চলে; installer-ও সেখানেই connect করে।
  - [ ] Server / hosting ঠিক করা (VPS + managed PostgreSQL)
  - [ ] Production `.env` (নতুন JWT secret, একই `DATA_ENCRYPTION_KEY`)
  - [ ] Installer build-এ `NEXT_PUBLIC_API_URL=https://<api-domain>/api`
- [x] **Login cookie → Bearer token** — backend অন্য domain-এ গেলে cookie login কাজ করবে না। Refresh token Electron `safeStorage`-এ রাখা।
- [ ] **Proxy-সহ profile আসল browser-এ যাচাই** — WebRTC ও ভাষার setting browserleaks.com-এ দেখে নিশ্চিত করা।

## 🟠 উচ্চ — মূল feature

- [x] **Trash page** — মুছে ফেলা profile দেখা, restore, স্থায়ীভাবে মোছা (backend-এ soft delete আছে)
- [x] **Proxies page** — saved proxy list, bulk import (TXT/CSV), check, profile-এ assign
- [x] **Groups & Tags** — backend API + UI, profile-এ group/tag
- [x] **Cookie import** — profile-এ cookie রাখা ও browser খোলার সময় বসানো (CDP)
- [x] **DiceFox (Firefox) launch** — এখন "Soon"; Firefox binary দিয়ে খোলা
- [x] **পুরনো profile-এর browser data** — backend-এর `BROWSER_PROFILES_DIR` থেকে নতুন `userData/profiles`-এ সরানোর script
- [x] **Running state backend-এ** — কোন profile কোন device-এ খোলা (lock + heartbeat), যাতে team-এ দুজন একসাথে না খোলে

## 🟡 মাঝারি — Team ও Account

- [x] **Settings page** — ভাষা, theme, Chrome path, browser data folder
- [x] **Team / Members** — invite, role (Owner / Admin / Manager / Member), group access
- [x] **Audit log** — কে কখন কোন profile খুলেছে / বদলেছে
- [ ] **Billing / Plan / Quota** — plan অনুযায়ী profile ও member সীমা, payment
- [ ] **Cloud sync** — profile data encrypt করে cloud-এ, অন্য PC থেকে একই session
- [x] **Password reset** (Forgot password) — OTP দিয়ে
- [x] **Device list** — login করা device দেখা ও বাতিল করা

## 🟡 মাঝারি — কোড ও UI

- [x] নিজে বানানো dropdown → shadcn `Select` / `DropdownMenu`
- [x] DB-র পুরনো default মান (`BasedOnIP`, `Close` …) নিজস্ব মানে migration
- [x] Backend-এর অব্যবহৃত package সরানো (`playwright*`, `puppeteer*`, `bcryptjs`, `http-errors`, `node-fetch`)
- [x] Backend-এর পুরনো server-side open/close API সরানো (Electron launcher চালু হলে)
- [x] Profiles page-এ "Last opened" কলাম (`lastOpenedAt` আছে)

## 🟢 পরে — Release ও মান

- [x] **Automated test** — unit (Vitest) ও API integration test (`docs/TESTING.md`)
  - [x] E2E: আসল Chrome / Firefox launch — proxy, UA, ভাষা, cookie, automation, বন্ধ (`npm run test:e2e`)
- [ ] **Code signing** — Windows SmartScreen সতর্কতা বন্ধ করতে
- [x] **Auto-update** (`electron-updater`)
- [x] **CI** — GitHub Actions: lint, type-check, unit + integration test (নিজস্ব Postgres), build
  - [x] Windows installer build CI-তে (artifact ১৪ দিন)
- [x] **Local API** — নিজের script দিয়ে profile start/stop (Puppeteer/Playwright)
- [x] **Extension center** — team-এ extension, group অনুযায়ী install
- [ ] **Trademark যাচাই** — "DiceLogin", "DiceCore", "DiceFox" নাম; Chromium/Firefox logo ব্যবহারের নিয়ম
- [ ] macOS build (চাহিদা থাকলে)

---

## চালানোর নিয়ম (dev)

```bash
pnpm dev:api                 # API — http://localhost:5000 (apps/api)
pnpm dev:desktop             # UI + Electron — http://localhost:8000 (apps/desktop)
pnpm dist                    # Windows installer
```

Test account: `test@dicelogin.dev` (dev database)
