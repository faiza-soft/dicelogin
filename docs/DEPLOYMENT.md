# Deploying with Docker (Coolify)

Production runs two containers from [docker-compose.yml](../docker-compose.yml): the API (`backend/`) and the website (`frontend/`). The PostgreSQL database is remote. Local development does not use Docker — run `pnpm dev` in `backend/` and `frontend/` as before.

## Coolify

1. **New resource → Docker Compose**, pick this repository and branch `main`, compose file `docker-compose.yml`.
2. **Environment variables**: the variables in [.env.docker.example](../.env.docker.example), without quotes.
   - `JWT_SECRET`, `REFRESH_SECRET`: two different values, `openssl rand -base64 48`.
   - `DATA_ENCRYPTION_KEY`: the **same** key the database was written with. A new key cannot read saved proxy passwords, 2FA secrets or cookies.
   - `SITE_URL` and `API_URL` (`https://dicelogin.com`, `https://api.dicelogin.com/api`). The API also allows the desktop app's address; the website is built with both, so after changing one, redeploy.
   - Only secrets the API reads at run time: in Coolify, untick **Buildtime** on `DATABASE_URL`, `JWT_SECRET`, `REFRESH_SECRET`, `DATA_ENCRYPTION_KEY` and `EMAIL_PASS`, so they are not passed to the image builds.
3. **Domains**: `backend` → `https://api.dicelogin.com:5000`, `frontend` → `https://dicelogin.com:3000` (the port tells Coolify which container port to use).
4. If the database is another Coolify resource on the same server, turn on **Advanced → Connect To Predefined Network** and use its internal host name in `DATABASE_URL`.
5. **Deploy.**

## What happens on deploy

- The API container runs `prisma migrate deploy` before it starts, so new migrations are applied automatically. To start without touching the schema, set `SKIP_MIGRATIONS=1`.
- The API refuses to start if `DATABASE_URL`, `JWT_SECRET`, `REFRESH_SECRET` or `DATA_ENCRYPTION_KEY` is missing, or if a secret is shorter than 32 characters.
- The website waits until the API is healthy.
- Health checks: `GET /api/health` on the API (checks the database), `/robots.txt` on the website.
- Stopping a container finishes open requests first (up to 10 seconds).

## After the first deploy

- Make yourself the first admin, in Coolify's terminal for the API container:
  - an address with an inbox: sign up on the website, then `node dist/scripts/grant-role.js you@example.com SUPER_ADMIN`;
  - or without the sign-up email: `ADMIN_PASSWORD='…' node dist/scripts/create-admin.js admin@example.com` (at least 12 characters).
  Then sign in and turn on two-step sign-in at /account/security — the admin area requires it.
- Admin → Billing → Payment methods.
- Admin → Settings: the support email and where staff alerts go.
- Build the desktop installer and upload it in Admin → Releases (see [RELEASING.md](RELEASING.md)).

## Files

Cloud-sync files and the desktop installers (Admin → Releases) are kept in the `api-storage` Docker volume — back it up. To use Cloudflare R2 instead, add `STORAGE_DRIVER: s3` and the `S3_*` variables to the backend in `docker-compose.yml` (listed at the end of `.env.docker.example`).

## Test locally

```bash
cp .env.docker.example .env   # fill in the values (no quotes around them)
docker compose up --build
```
