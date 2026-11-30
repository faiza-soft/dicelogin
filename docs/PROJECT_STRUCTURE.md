# Project structure

```
dicelogin/
├── backend/     API — Express + Prisma + PostgreSQL           (api.dicelogin.com)
├── desktop/     DiceLogin desktop app — Electron + Next.js     (installer)
├── frontend/    website + user portal + super admin (/admin)  (dicelogin.com)   — see FRONTEND_PLAN.md
└── docs/
```

Each folder is an **independent project**: its own `package.json`, lockfile, scripts, `.env` and CI job. Nothing is shared between them through a common package — if two projects need the same logic, each keeps its own copy. There is no workspace at the repository root.

| Project | Package manager | Runs on |
|---|---|---|
| `backend` | pnpm | http://localhost:5000 |
| `desktop` | pnpm (`node-linker=hoisted` for electron-builder) | UI http://localhost:8000 + Electron window |
| `frontend` | pnpm | http://localhost:3000 |

## frontend (planned)

- **Website** — home, features, pricing, download, docs, privacy, terms (original copy and design).
- **User portal** (`/account`) — overview and usage, team, devices, downloads, billing, security. Same account and backend; httpOnly cookies.
- **Super admin** (`/admin`) — only `SUPER_ADMIN`: overview, users (suspend, sign out everywhere), teams, plans, announcements, system, admin log. Backend adds `/api/admin/*`, an admin audit log and required 2FA.
