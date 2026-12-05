#!/bin/sh
set -e

# Apply new database migrations (safe to run on every start: already applied ones are skipped).
# Set SKIP_MIGRATIONS=1 to start without touching the database schema.
if [ "${SKIP_MIGRATIONS:-}" != "1" ]; then
  echo "Applying database migrations..."
  ./node_modules/.bin/prisma migrate deploy
fi

exec node dist/server.js
