# DiceLogin — বাকি কাজ

> শেষ আপডেট: 2026-12-13 · বিস্তারিত পরিকল্পনা: [PROJECT_PLAN.md](PROJECT_PLAN.md) · Design: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
> Priority: 🔴 জরুরি · 🟠 উচ্চ · 🟡 মাঝারি · 🟢 পরে

---

## ✅ যা হয়ে গেছে (সংক্ষেপে)

- **Desktop app:** login, profiles (number, group, tag, trash), DiceCore / DiceFox নিজের engine, proxy (HTTP / SOCKS4/5, Change IP, check), cookie import, extension center, local API, team ও role, audit log, auto-update
- **Cloud sync:** profile session encrypt করে cloud-এ, team-এর সব কম্পিউটারে; backup; অন্য account-এ profile transfer
- **Server:** production-এ deploy (Coolify, `api.dicelogin.com`), bearer token login, security headers, rate limit, abuse বন্ধ
- **Website:** pricing (size builder, yearly 30% ছাড়, add-on), download (Windows / macOS / Linux), blog, comparison পেজ, SEO, unsubscribe
- **Account:** billing ও invoice (crypto payment), coupon, referral ও account credit, support ticket, 2-step, device, account delete, news email বন্ধ করা
- **Admin:** dashboard, users, workspaces, tickets (assign, saved reply), abuse, billing, sales (Custom plan), plans, referrals, emails, content, releases, system (Cloudinary-তে ছবি সরানো), staff, admin log, CSV export
- **মান:** unit + integration test, desktop-এ আসল browser E2E (Windows / macOS / Linux), admin Playwright E2E, সব CI-তে

---

## 🔴 জরুরি (আপনার নিজের কাজ)

- [ ] **`DATA_ENCRYPTION_KEY`-এর backup** — password manager-এ রাখা। হারালে সব saved password ও sync data পড়া যাবে না।
- [ ] **Production-এ একবার দেখা:** Admin → System → ছবি Cloudinary-তে সরানো; Admin → Emails → "Send me a test" (তারপর draft মুছে ফেলা)
- [ ] **Referral সেটিংস দেখা:** Admin → Referrals (১০% ছাড়, ২০% পুরস্কার, ১২ মাস, ১৪ দিন)

## 🟡 মাঝারি

- [ ] **আসল browser-এ হাতে যাচাই** — proxy-সহ profile খুলে browserleaks.com-এ IP, WebRTC, ভাষা, time zone
- [ ] **Trademark যাচাই** — "DiceLogin", "DiceCore", "DiceFox" নাম; Chromium/Firefox logo ব্যবহারের নিয়ম

## 🟢 পরে / আপাতত বাদ

- [ ] **Code signing** — Windows SmartScreen ও macOS Developer ID (খরচ আছে; আপাতত বাদ)
- [ ] Secret rotation, DiceSMS / DiceProxy (আপাতত বাদ)

---

## চালানোর নিয়ম (dev)

```bash
cd backend && pnpm dev       # API — http://localhost:5000
cd desktop && pnpm dev       # UI + Electron — http://localhost:8000
cd desktop && pnpm dist      # Windows installer
```

Test account: `test@dicelogin.dev` (dev database)
