# Development setup

Monorepo layout and the reasons behind it: [`MONOREPO_PLAN.md`](MONOREPO_PLAN.md).

```
apps/api       backend — Express + Prisma (http://localhost:5000)
apps/desktop   desktop app — Electron + Next.js (UI on http://localhost:8000)
```

## Install

Needs Node 24 and pnpm 9. Each app has its own lockfile, so install them one by one:

```powershell
cd apps/api
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec prisma generate

cd ../desktop
pnpm install --frozen-lockfile --ignore-scripts
node node_modules/electron/install.js
```

`--ignore-scripts` is on purpose: on Windows, pnpm 9 in this workspace layout runs some dependency install scripts without `node` on the PATH, so they fail. None of them are needed except the two steps above (Prisma client, Electron binary). CI installs the same way.

## Environment files (never committed)

- `apps/api/.env` — copy from `apps/api/.env.example`. Keep a safe copy of `DATA_ENCRYPTION_KEY`: without it, stored passwords, cookies and proxy passwords can't be read.
- `apps/desktop/.env.local` — `NEXT_PUBLIC_API_URL` if the API isn't on `http://localhost:5000/api`.

## Run

From the repository root:

```powershell
pnpm dev:api       # API
pnpm dev:desktop   # Next.js UI + Electron window
```

## Check before committing

```powershell
pnpm typecheck
pnpm lint
pnpm test          # unit tests; API integration tests need TEST_DATABASE_URL (see TESTING.md)
pnpm test:e2e      # real Chrome / Firefox launch checks
pnpm dist          # Windows installer → apps/desktop/release/
```
