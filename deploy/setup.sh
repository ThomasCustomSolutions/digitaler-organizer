#!/usr/bin/env bash
# Erster Start des Organizers auf einem Server mit Docker.
# Legt .env mit Zufalls-Schlüsseln an (nur wenn es sie noch nicht gibt) und startet alles.
#   ./setup.sh                       Domain automatisch: <IP>.sslip.io
#   DOMAIN=organizer.firma.de ./setup.sh
# Bei privatem Image vorher:  echo <TOKEN> | docker login ghcr.io -u <GITHUB-NAME> --password-stdin
set -euo pipefail
cd "$(dirname "$0")"

rand() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "${1:-40}"; }

if [ ! -f .env ]; then
  if [ -z "${DOMAIN:-}" ]; then
    IP=$(curl -fsS --max-time 5 http://169.254.169.254/hetzner/v1/metadata/public-ipv4 2>/dev/null \
      || curl -fsS --max-time 5 https://api.ipify.org)
    DOMAIN="${IP//./-}.sslip.io"
  fi
  cp .env.example .env
  sed -i \
    -e "s|^DOMAIN=.*|DOMAIN=\"$DOMAIN\"|" \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=\"$(rand 32)\"|" \
    -e "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=\"$(rand 48)\"|" \
    -e "s|^CRON_SECRET=.*|CRON_SECRET=\"$(rand 32)\"|" \
    .env
  echo "→ .env angelegt für https://$DOMAIN"
fi

[ "${SKIP_PULL:-}" = 1 ] || docker compose pull

# Push-Schlüssel einmalig mit der App selbst erzeugen (web-push steckt im Image)
if grep -q '^VAPID_PUBLIC_KEY=""' .env; then
  KEYS=$(docker compose run --rm --no-deps --entrypoint node app \
    -e "const k=require('web-push').generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)")
  read -r PUB PRIV <<<"$KEYS"
  sed -i -e "s|^VAPID_PUBLIC_KEY=.*|VAPID_PUBLIC_KEY=\"$PUB\"|" \
         -e "s|^VAPID_PRIVATE_KEY=.*|VAPID_PRIVATE_KEY=\"$PRIV\"|" .env
fi

docker compose up -d
. ./.env
echo
echo "✔ Organizer startet unter: https://$DOMAIN"
echo "  (das HTTPS-Zertifikat braucht beim ersten Aufruf ein paar Sekunden)"
echo "  Das erste Konto, das du anlegst, wird Admin."
