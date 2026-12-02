# Database backups and restore

For whoever runs the DiceLogin server. The database holds every account, profile, encrypted secret and invoice, so it needs backups that are tested.

## What to back up

| What | Where | How |
|---|---|---|
| PostgreSQL database | `DATABASE_URL` | `pg_dump`, nightly |
| Cloud sync snapshots | the storage bucket (`STORAGE_DRIVER=s3`) or `STORAGE_DIR` (local driver) | bucket versioning, or copy the folder |
| Secrets | the server's `.env` | a password manager, never in git or in the backups bucket |

Keep `DATA_ENCRYPTION_KEY` safe and separate. A database backup without it can't decrypt profile secrets or workspace sync keys. If it is lost, restoring the database won't bring those back.

## Nightly database dump

Run once a night (cron, systemd timer, or the hosting provider's scheduler):

```sh
#!/bin/sh
set -eu
STAMP=$(date -u +%Y-%m-%d)
DIR=/var/backups/dicelogin
mkdir -p "$DIR/daily" "$DIR/weekly"

# custom format: compressed, and pg_restore can restore single tables
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$DIR/daily/dicelogin-$STAMP.dump"

# Sundays: keep a weekly copy too
[ "$(date -u +%u)" = 7 ] && cp "$DIR/daily/dicelogin-$STAMP.dump" "$DIR/weekly/"

# keep 7 daily and 4 weekly
ls -1t "$DIR"/daily/*.dump | tail -n +8 | xargs -r rm --
ls -1t "$DIR"/weekly/*.dump | tail -n +5 | xargs -r rm --
```

Then copy `/var/backups/dicelogin` off the server, for example to a second bucket in another region with versioning and a 35-day lifecycle rule. A backup kept only on the same server is lost along with that server.

If the database is a managed service (Neon, Supabase, RDS…), turn on its point-in-time recovery as well. The dump is still worth keeping, because it doesn't depend on the provider.

## Storage bucket

- S3 / R2: turn on **object versioning**, with a lifecycle rule that deletes non-current versions after 30 days.
- Local driver: include `STORAGE_DIR` in the server's file backups.

Snapshots are already encrypted with each workspace's key, so the bucket copy doesn't need extra encryption to protect the content.

## Restore drill (once a quarter)

Run it on a separate database. Never restore onto production to test.

1. Create an empty database, for example `createdb dicelogin_restore`.
2. `pg_restore --no-owner --dbname=postgres://…/dicelogin_restore /var/backups/dicelogin/daily/dicelogin-<date>.dump`
3. Point a local backend at it with the production `DATA_ENCRYPTION_KEY`. Then check:
   - `npx prisma migrate status` reports "up to date",
   - you can sign in with a test account,
   - a profile's edit form shows its proxy password, which proves the encryption key matches,
   - **Account → Usage** and the admin dashboard load.
4. Write down the date, the dump used, and how long the restore took (this is your recovery time).
5. Drop the restore database.

## Restoring for real

1. Put the site in maintenance mode: **Admin → System → Maintenance**.
2. Stop the backend.
3. Restore the newest good dump into a new database. Keep the broken one until you're sure it's no longer needed.
4. Change `DATABASE_URL` to the restored database and start the backend.
5. Run `npx prisma migrate deploy` (it does nothing if the dump is already up to date).
6. Turn maintenance off. Tell users that changes after the dump's time were lost.

## What is kept and for how long

| Data | Kept |
|---|---|
| Sign-in history (`LoginEvent`) | 180 days |
| App error reports (`ClientError`) | 90 days |
| Usage sessions (`ProfileSession`) | not removed automatically; Usage shows up to 365 days |
| Audit log | until the account is deleted |
