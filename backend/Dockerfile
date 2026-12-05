# DiceLogin API — production image
# Build:  docker build -t dicelogin-api ./backend
# Run:    docker run --env-file backend/.env -p 5000:5000 dicelogin-api
# On start it applies new database migrations, then starts the API.

FROM node:24-slim AS base
# OpenSSL for Prisma; certificates for HTTPS calls (email, R2, webhooks)
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /app

# ── build: install everything, generate the Prisma client, compile TypeScript ──
FROM base AS build
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY prisma ./prisma
RUN pnpm exec prisma generate
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build \
  && pnpm prune --prod

# ── run: only what the API needs ──
FROM base AS run
ENV NODE_ENV=production \
    PORT=5000 \
    STORAGE_DIR=/app/storage
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --chown=node:node package.json docker-entrypoint.sh ./
RUN mkdir -p /app/storage && chown node:node /app/storage && chmod +x docker-entrypoint.sh
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["./docker-entrypoint.sh"]
