# --- Abhängigkeiten installieren ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- App bauen ---
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npm run build

# --- Nur das Nötigste für den Betrieb ---
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    TZ=Europe/Berlin
RUN apk add --no-cache tzdata

# Prisma-CLI separat, damit beim Start die Migrationen laufen können
WORKDIR /migrate
RUN npm init -y >/dev/null && npm install --no-save prisma@7.10.1 dotenv@18 >/dev/null
COPY prisma ./prisma
COPY prisma.config.ts ./

WORKDIR /app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

USER node
EXPOSE 3000
CMD ["sh", "-c", "cd /migrate && npx prisma migrate deploy && cd /app && node server.js"]
