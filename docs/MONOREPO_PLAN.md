# DiceLogin monorepo plan

```
dicelogin/
├── apps/
│   ├── api/          backend — Express + Prisma (was backend/)
│   ├── desktop/      desktop app — Electron + Next.js (was frontend/)
│   ├── web/          website + user portal (dicelogin.com, /account)
│   └── admin/        super admin (admin.dicelogin.com)
├── packages/
│   ├── shared/       logic used in more than one app: parsers, API types, rules
│   └── ui/           design shared by desktop, web and admin: logo, tokens, components
├── docs/
├── pnpm-workspace.yaml
└── package.json      root scripts for all apps
```

## Why these names

| Name | Why |
|---|---|
| `api` | Says what it is; matches `api.dicelogin.com` |
| `desktop` | What users install; "frontend" stops being clear once there is a website |
| `web` | Website and the signed-in account portal share design and login |
| `admin` | Separate app: admin code never ships to the public site, it can sit behind its own domain, IP allowlist and 2FA, and a bug on the website can't reach it |
| `packages/shared` | Proxy / cookie / store-link parsing and rules are written once and used everywhere |

## Phases

1. **Restructure** — move `backend/` → `apps/api`, `frontend/` → `apps/desktop` (history kept), one pnpm workspace (`node-linker=hoisted` for electron-builder, a lockfile per app so versions don't drift), update CI / docs / scripts. Done when every test, the real-browser E2E, the installer build and CI pass.
2. **`packages/shared` and `packages/ui`** — move duplicated parsers and rules, share API types, logo, theme tokens and common components.
3. **`apps/admin`** — `/api/admin/*` for `SUPER_ADMIN` only, admin audit log, suspend users (signs them out everywhere), required 2FA, optional IP allowlist. Pages: overview, users, teams, plans, announcements, system, admin log.
4. **`apps/web`** — website (home, features, pricing, download, docs, privacy, terms; original copy and design) and `/account` (overview and usage, team, devices, downloads, billing, security). Same account and backend; httpOnly cookies.
5. **Deploy** (once a server is chosen) — `dicelogin.com`, `admin.dicelogin.com`, `api.dicelogin.com`, `download.dicelogin.com`.

## Decisions needed later

- Domain (before phase 4)
- Admin IP allowlist yes / no (phase 3)
- Payment gateway (before billing)
- Website copy and images (draft provided, owner edits)
