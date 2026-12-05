# Deploying with Docker (Coolify)

Production runs two containers from [docker-compose.yml](../docker-compose.yml): the API (`backend/`) and the website (`frontend/`). The PostgreSQL database is remote. Local development does not use Docker — run `pnpm dev` in `backend/` and `frontend/` as before.

## Coolify

1. **New resource → Docker Compose**, pick this repository and branch `main`, compose file `docker-compose.yml`.
2. **Environment variables**: every variable in [.env.docker.example](../.env.docker.example).
   - `JWT_SECRET`, `REFRESH_SECRET`: two different values, `openssl rand -base64 48`.
   - `DATA_ENCRYPTION_KEY`: the **same** key the database was written with. A new key cannot read saved proxy passwords, 2FA secrets or cookies.
   - `CLIENT_URL`: the website address plus the desktop app's address, comma-separated (`https://dicelogin.com,http://localhost:17800`).
   - `NEXT_PUBLIC_*` are built into the website. After changing one, redeploy.
3. **Domains**: `backend` → `https://api.dicelogin.com` (port 5000), `frontend` → `https://dicelogin.com` (port 3000).
4. **Deploy.**

## What happens on deploy

- The API container runs `prisma migrate deploy` before it starts, so new migrations are applied automatically. To start without touching the schema, set `SKIP_MIGRATIONS=1`.
- The API refuses to start if `DATABASE_URL`, `JWT_SECRET`, `REFRESH_SECRET` or `DATA_ENCRYPTION_KEY` is missing, or if a secret is shorter than 32 characters.
- The website waits until the API is healthy.
- Health checks: `GET /api/health` on the API (checks the database), `/robots.txt` on the website.
- Stopping a container finishes open requests first (up to 10 seconds).

## After the first deploy

- Make yourself the first admin: sign up on the website, then in Coolify's terminal for the API container run `node dist/scripts/grant-role.js you@example.com SUPER_ADMIN`.
- Admin → Billing → Payment methods.
- Build the desktop installer with `NEXT_PUBLIC_API_URL=https://api.dicelogin.com/api` (see [RELEASING.md](RELEASING.md)).

## Files

With `STORAGE_DRIVER=local`, cloud-sync files are kept in the `api-storage` Docker volume — back it up, or use `STORAGE_DRIVER=s3` with Cloudflare R2.

## Test locally

```bash
cp .env.docker.example .env   # fill in the values (no quotes around them)
docker compose up --build
```
