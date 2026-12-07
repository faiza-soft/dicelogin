# Testing

## What runs where

| Suite | Where | Needs |
|---|---|---|
| Backend unit tests (`backend/src/**/*.test.ts`) | `pnpm test` in `backend/` | nothing |
| Backend integration tests (`backend/tests/integration`) — auth, refresh tokens, devices, team roles and group access, locks, encrypted secrets, saved proxies, audit log | `pnpm test` in `backend/` | `TEST_DATABASE_URL` (skipped without it) |
| Desktop app unit tests (`desktop/src/**/*.test.ts`, `desktop/electron/**/*.test.ts`) — proxy paste parser, user-agent, cookie checks, Firefox `user.js` | `pnpm test` in `desktop/` | nothing |
| Launcher E2E (`desktop/e2e/launcher.e2e.ts`) — opens real Chrome and Firefox through a password-protected test proxy and checks the proxy, user-agent, language, imported cookies, the automation endpoint and a clean stop | `pnpm test:e2e` in `desktop/` | Chrome and/or Firefox installed (each is skipped if missing); no backend. With `DICELOGIN_E2E_DOWNLOAD=1` it also downloads DiceCore and DiceFox and opens profiles with them |
| Responsive check (`frontend/scripts/responsive-check.mjs`) — every public page at phone (360, 390), tablet (768, 1024), laptop and 4K/TV sizes, also with the mobile menu open; fails if a page is wider than the screen and names what sticks out | `pnpm test:responsive` in `frontend/` | the website running (`pnpm start` or `pnpm dev`; `BASE_URL` for another address) and Chrome (`CHROME_PATH` if not found) |
| CI (`.github/workflows/ci.yml`) | every push and pull request | GitHub runs its own Postgres; a Windows job runs the launcher E2E and builds the installer (kept for 3 days when CI is run by hand: Actions → CI → Run workflow) |

CI also type-checks both projects, lints the desktop app, checks that the Prisma schema matches the migrations, and builds both.

## Integration tests run on a separate database only

`backend/tests/setup.ts` always points Prisma at `TEST_DATABASE_URL` and refuses the production host. The tests **empty the database** before each file, so never give them a database with real data.

A throwaway local Postgres without installing anything:

```bash
cd backend
npx prisma dev -n dicelogin-test -d          # prints postgres://postgres:postgres@localhost:<port>/template1?sslmode=disable
DATABASE_URL="<that url>" npx prisma migrate deploy
TEST_DATABASE_URL="<that url>&pgbouncer=true&connection_limit=1" pnpm test
npx prisma dev stop dicelogin-test && npx prisma dev rm dicelogin-test
```

(`prisma dev` accepts one connection at a time, hence `pgbouncer=true&connection_limit=1`. A normal Postgres does not need them.)

## Not automated yet

Extensions from the real Chrome Web Store / Firefox Add-ons and the full UI flows are still checked by hand.
