# Frontend plan — website, user portal, super admin

`frontend/` is an independent Next.js project (own package.json and lockfile, see [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md)). Server-rendered, so the website is indexed by search engines. Same look as the desktop app; UI components are copied, not shared.

| Part | URL | Who |
|---|---|---|
| Website | `/`, `/features`, `/pricing` … | everyone |
| Auth | `/login`, `/signup`, `/forgot-password`, `/invite` | everyone |
| User portal | `/account/*` | signed-in users, by workspace role |
| Super admin | `/admin/*` | staff only, by platform role |

Sign-in uses the backend's httpOnly cookies (`dicelogin.com` + `api.dicelogin.com` are the same site). Portal and admin pages fetch from the browser; website pages are static.

## Decisions (2026-11-30)

- **Billing:** provider-neutral. Plans, subscriptions and invoices live in our database; staff can assign a plan by hand. A payment provider (Paddle / Lemon Squeezy / local gateway) plugs in later.
- **Staff roles:** SUPER_ADMIN, ADMIN, SUPPORT, FINANCE.
- **Website language:** English.
- **Profiles:** managed only in the desktop app — the portal has no profile list.

## Roles

**Platform (staff)** — `User.role`

| Role | Can |
|---|---|
| SUPER_ADMIN | everything; staff, plans, system settings |
| ADMIN | users, workspaces, suspend, announcements, releases, abuse |
| SUPPORT | read users; sign out sessions, reset 2FA; tickets; abuse |
| FINANCE | subscriptions, invoices, refunds, coupons |
| USER | customer |

**Workspace** — OWNER (the account itself), ADMIN, MANAGER, MEMBER (already in the backend).

## Website pages

Home · Features (+ `/features/[slug]`: fingerprints, proxies, team, automation, extensions, cookies) · Use cases (`/use-cases/[slug]`: e-commerce, affiliate, social media, ads, agencies) · Pricing · Download · Docs (`/docs/[slug]`) · Changelog · Blog · About · Contact · Legal (terms, privacy, refund policy, acceptable use, cookies) · 404.

Docs, blog and changelog are files in the repo (no CMS).

## User portal `/account`

| Page | OWNER | ADMIN | MANAGER | MEMBER |
|---|:-:|:-:|:-:|:-:|
| Overview — plan, usage | ✅ | ✅ | ✅ | ✅ |
| Workspaces — teams I'm in, invitations, leave | ✅ | ✅ | ✅ | ✅ |
| Team — invite, roles, group access | ✅ | ✅ | — | — |
| Audit log | ✅ | ✅ | — | — |
| Billing — plan, invoices, cancel | ✅ | — | — | — |
| Security — password, 2FA | ✅ | ✅ | ✅ | ✅ |
| Devices — signed-in sessions | ✅ | ✅ | ✅ | ✅ |
| Downloads | ✅ | ✅ | ✅ | ✅ |
| Support tickets | ✅ | ✅ | ✅ | ✅ |
| Notifications (announcements) | ✅ | ✅ | ✅ | ✅ |

## Super admin `/admin`

| Page | SUPER_ADMIN | ADMIN | SUPPORT | FINANCE |
|---|:-:|:-:|:-:|:-:|
| Dashboard — signups, active users, revenue, devices, profiles | ✅ | ✅ | ✅ | ✅ |
| Users — search, detail, suspend, sign out everywhere, reset 2FA, verify | ✅ | ✅ | view + sign out / 2FA | view |
| Workspaces — owner, members, usage | ✅ | ✅ | view | view |
| Plans & limits | ✅ | view | — | view |
| Billing — subscriptions, invoices, refunds, coupons | ✅ | view | — | ✅ |
| Support tickets | ✅ | ✅ | ✅ | — |
| Announcements | ✅ | ✅ | — | — |
| Releases — latest / minimum version | ✅ | ✅ | — | — |
| Abuse reports | ✅ | ✅ | ✅ | — |
| System — health, maintenance mode | ✅ | view | — | — |
| Staff | ✅ | — | — | — |
| Admin log | ✅ | own | — | — |

Security: staff must use 2FA; every staff action goes to the admin log; staff never see a user's passwords, cookies or proxy passwords; no "log in as user".

## Backend additions

Platform roles, `User.suspendedAt`, TOTP 2FA + backup codes, `Plan` / `Subscription` / `Invoice` / `Coupon` with limit checks, `Announcement`, `SupportTicket`, `AbuseReport`, `AdminAuditLog`, `AppRelease`; routes `/api/account/*`, `/api/admin/*`, public `/api/public/*` (plans, latest release, announcements). Desktop app: announcement banner, plan limits, minimum version.

## Phases — all done (2026-11-30)

1. Frontend project, design system, layouts, auth pages (cookie sign-in)
2. Website — all public pages, docs and changelog
3. User portal — overview, workspaces, team, audit, security + 2FA, devices, downloads
4. Super admin core — staff roles, required 2FA, dashboard, users, workspaces, staff, admin log
5. Billing — plans, limits, subscriptions, invoices, coupons; portal billing; admin finance
6. Support tickets, announcements, releases, abuse reports, system page

Where to manage things now: plans and prices in **Admin → Plans**; payments in **Admin → Billing**; banners in **Admin → Announcements**; download link and minimum desktop version in **Admin → Releases**; maintenance mode in **Admin → System**.
