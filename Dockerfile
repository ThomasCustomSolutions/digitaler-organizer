# --- Abhängigkeiten installieren ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: "prisma generate" läuft erst im Build-Schritt, wenn das Schema da ist
RUN npm ci --ignore-scripts

# --- App bauen ---
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Platzhalter nur für den Build (Next.js lädt dabei die Module einmal).
# Zur Laufzeit kommen die echten Werte aus den Umgebungsvariablen von Render.
RUN npx prisma generate && \
    BETTER_AUTH_SECRET=build-placeholder-build-placeholder-0000 npm run build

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
# Dem Nutzer node gehören, damit Next.js seinen Seiten-Cache (.next/server) schreiben darf (sonst EACCES im Log)
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

USER node
EXPOSE 3000
CMD ["sh", "-c", "cd /migrate && npx prisma migrate deploy && cd /app && node server.js"]
