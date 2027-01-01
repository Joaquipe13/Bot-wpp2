# Se construye desde la raíz del repo: docker build -f apps/web/Dockerfile .
FROM node:24-alpine AS builder
WORKDIR /app
RUN apk add --no-cache python3 make g++ && npm install -g pnpm@9.15.9
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --production=false --filter @top/web... --filter top-antipala
COPY packages/core packages/core
COPY apps/web apps/web
RUN pnpm --filter @top/web build

FROM node:24-alpine
WORKDIR /app
# ffmpeg: pasa los audios que se suben al formato de WhatsApp.
# Este renglón es igual al del bot a propósito: así las dos imágenes comparten esos 140 MB.
RUN apk add --no-cache sqlite ffmpeg
RUN addgroup -g 1001 -S nodejs && adduser -S web -u 1001 -G nodejs
COPY --from=builder --chown=web:nodejs /app/apps/web/.output ./
RUN mkdir -p /app/data && chown web:nodejs /app/data
USER web
ENV NODE_ENV=production TZ=America/Argentina/Buenos_Aires PORT=3000
EXPOSE 3000
CMD ["node", "server/index.mjs"]
