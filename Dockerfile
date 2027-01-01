# Bot de WhatsApp. La web tiene su propia imagen en apps/web/Dockerfile.

# ── Stage 1: dependencias de producción (compila better-sqlite3 para Alpine) ──
FROM node:24-alpine AS deps
WORKDIR /app
RUN apk add --no-cache python3 make g++ && npm install -g pnpm@9.15.9
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/core/package.json packages/core/
COPY apps/bot/package.json apps/bot/
RUN pnpm install --frozen-lockfile --prod --filter @top/bot...

# ── Stage 2: compilar TypeScript ──────────────────────────────────────────────
FROM node:24-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm@9.15.9
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/core/package.json packages/core/
COPY apps/bot/package.json apps/bot/
# --ignore-scripts: tsc solo necesita los .d.ts, no el addon nativo compilado
RUN pnpm install --frozen-lockfile --production=false --ignore-scripts --filter @top/bot... --filter top-antipala
COPY packages/core packages/core
COPY apps/bot apps/bot
RUN pnpm --filter @top/core build && pnpm --filter @top/bot build

# ── Stage 3: imagen final de producción ───────────────────────────────────────
FROM node:24-alpine AS runner
WORKDIR /app

# sqlite: CLI para consultar/cargar datos a mano en /app/data/data.db
# ffmpeg: convierte fotos y videos en stickers
# El mismo renglón está en la imagen de la web, para compartirlo.
RUN apk add --no-cache sqlite ffmpeg

RUN addgroup -g 1001 -S nodejs \
    && adduser -S botuser -u 1001 -G nodejs

COPY --from=deps --chown=botuser:nodejs /app ./
COPY --from=builder --chown=botuser:nodejs /app/packages/core/dist packages/core/dist
COPY --from=builder --chown=botuser:nodejs /app/apps/bot/dist apps/bot/dist
COPY --chown=botuser:nodejs audios ./audios

# Directorio montado como volumen en runtime (DB + sesión de WhatsApp, ambas en SQLite)
RUN mkdir -p /app/data && chown botuser:nodejs /app/data

USER botuser
ENV NODE_ENV=production
# Sin esto el contenedor usa UTC y desde las 21:00 "hoy" sería el día siguiente
ENV TZ=America/Argentina/Buenos_Aires

CMD ["node", "apps/bot/dist/index.js"]
