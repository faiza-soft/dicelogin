# Development setup

Layout: [`PROJECT_STRUCTURE.md`](PROJECT_STRUCTURE.md) — `backend/`, `desktop/` (and later `frontend/`) are independent projects. Install and run each one from its own folder. Needs Node 24 and pnpm 9.

## backend

```powershell
cd backend
pnpm install
pnpm dev            # http://localhost:5000
```

`backend/.env` — copy from `.env.example`. `BILLING_INSTRUCTIONS` is the payment text customers see on an unpaid invoice (bank / bKash details). Keep a safe copy of `DATA_ENCRYPTION_KEY`: without it, stored passwords, cookies and proxy passwords can't be read.

## desktop

```powershell
cd desktop
pnpm install
pnpm dev            # Next.js UI on http://localhost:8000 + the Electron window
```

`desktop/.env.local` — `NEXT_PUBLIC_API_URL` if the API isn't on `http://localhost:5000/api`.

## frontend

```powershell
cd frontend
pnpm install
pnpm dev            # website + /account + /admin on http://localhost:3000
```

`frontend/.env.local` — copy from `.env.example`. The backend's `CLIENT_URL` must include `http://localhost:3000` so the browser can sign in with cookies.

Website text lives in `frontend/src/content/site.ts` (features, use cases, plans, FAQ) and `frontend/content/` (Markdown: docs, blog, changelog, legal).

## First super admin

```powershell
cd backend
pnpm tsx src/scripts/grant-role.ts you@company.com SUPER_ADMIN
```

Then sign in on the website, turn on two-step sign-in at `/account/security`, and open `/admin`. Add other staff from **Admin → Staff**.

## Billing today

Customers pick a plan at `/account/billing` and get an invoice. When the money arrives, staff (Super admin / Finance) open **Admin → Billing → Invoices → Mark paid** with the payment reference — the plan starts at once. Plans, prices and limits are edited in **Admin → Plans**.

## Check before committing

```powershell
cd backend;  pnpm typecheck; pnpm test          # integration tests need TEST_DATABASE_URL (TESTING.md)
cd desktop;  pnpm exec eslint src electron e2e; pnpm typecheck; pnpm test
cd desktop;  pnpm test:e2e                      # real Chrome / Firefox launch checks
cd desktop;  pnpm dist                          # Windows installer → desktop/release/
cd frontend; pnpm lint; pnpm typecheck; pnpm test; pnpm build
```
