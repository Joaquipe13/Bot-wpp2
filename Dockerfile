# ── Stage 1: dependencias de producción (compila better-sqlite3 para Alpine) ──
FROM node:20-alpine AS deps
WORKDIR /app

RUN apk add --no-cache python3 make g++
RUN corepack enable

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

# ── Stage 2: compilar TypeScript ──────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml .npmrc ./
# --ignore-scripts: tsc solo necesita los .d.ts, no el addon nativo compilado
# (ese binario nunca sale de este stage, así que compilarlo acá es trabajo tirado)
RUN pnpm install --frozen-lockfile --production=false --ignore-scripts

COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

# ── Stage 3: imagen final de producción ───────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

# sqlite: CLI para consultar/cargar datos a mano en /app/data/data.db
# ffmpeg: convierte fotos y videos en stickers
RUN apk add --no-cache sqlite ffmpeg

RUN addgroup -g 1001 -S nodejs \
    && adduser -S botuser -u 1001 -G nodejs

# --chown asigna el dueño durante la copia (sin recorrer el árbol aparte),
# así node_modules (lo pesado) solo se re-chownea cuando esa capa cambia de
# verdad, no en cada build por un cambio de código en src/.
COPY --from=deps --chown=botuser:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=botuser:nodejs /app/dist ./dist
COPY --chown=botuser:nodejs audios ./audios
COPY --chown=botuser:nodejs package.json ./

# Directorio montado como volumen en runtime (DB + sesión de WhatsApp, ambas en SQLite)
RUN mkdir -p /app/data && chown botuser:nodejs /app/data

USER botuser
ENV NODE_ENV=production
# Sin esto el contenedor usa UTC y desde las 21:00 "hoy" sería el día siguiente
ENV TZ=America/Argentina/Buenos_Aires

CMD ["node", "dist/index.js"]
