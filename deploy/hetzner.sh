#!/usr/bin/env bash
# Organizer auf einem frischen Hetzner-Cloud-Server hochziehen – oder wieder löschen.
#
# Voraussetzung: hcloud CLI (https://github.com/hetznercloud/cli) und ein API-Token:
#   export HCLOUD_TOKEN=...          (Hetzner Console → Projekt → Sicherheit → API-Tokens, Lesen & Schreiben)
# Nur falls das Image privat ist (Standard bei privatem Repo):
#   export GHCR_USER=ThomasCustomsSolutions GHCR_TOKEN=...   (GitHub-Token nur mit "read:packages")
#
#   ./deploy/hetzner.sh up [name]       Server anlegen, Organizer starten, URL ausgeben
#   ./deploy/hetzner.sh status [name]   IP, URL und ob die App antwortet
#   ./deploy/hetzner.sh update [name]   neuestes Image ziehen und neu starten (per SSH)
#   ./deploy/hetzner.sh down [name]     Server LÖSCHEN (Daten weg, Kosten stoppen)
#
# Optional: SERVER_TYPE (Standard cx23), LOCATION (Standard nbg1 = Nürnberg; fsn1 = Falkenstein),
#           DOMAIN (eigene Domain statt <ip>.sslip.io), SSH_KEY (Pfad zum öffentlichen Schlüssel)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CMD="${1:-}"; NAME="${2:-organizer}"
SERVER_TYPE="${SERVER_TYPE:-cx23}"; LOCATION="${LOCATION:-nbg1}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/id_ed25519.pub}"

: "${HCLOUD_TOKEN:?Bitte zuerst HCLOUD_TOKEN setzen (Hetzner API-Token)}"
command -v hcloud >/dev/null || { echo "hcloud CLI fehlt: https://github.com/hetznercloud/cli/releases"; exit 1; }

ip_of() { hcloud server ip "$NAME" 2>/dev/null; }

# Baut die cloud-init-Datei: Docker installieren, Deploy-Dateien ablegen, setup.sh starten.
# Die Dateien werden direkt mitgeschickt, der Server braucht also keinen Zugriff aufs (private) Repo.
cloud_init() {
  local f
  echo "#cloud-config"
  echo "package_update: true"
  echo "packages: [curl, ca-certificates]"
  echo "write_files:"
  for f in docker-compose.yml Caddyfile .env.example setup.sh; do
    echo "  - path: /opt/organizer/$f"
    [ "$f" = setup.sh ] && echo "    permissions: '0755'"
    echo "    encoding: b64"
    echo "    content: $(base64 -w0 "$HERE/$f")"
  done
  echo "runcmd:"
  echo "  - curl -fsSL https://get.docker.com | sh"
  if [ -n "${GHCR_TOKEN:-}" ]; then
    echo "  - echo '$GHCR_TOKEN' | docker login ghcr.io -u '${GHCR_USER:-ThomasCustomsSolutions}' --password-stdin"
  fi
  echo "  - cd /opt/organizer && DOMAIN='${DOMAIN:-}' ./setup.sh > /var/log/organizer-setup.log 2>&1"
}

url_of() {
  local ip; ip=$(ip_of)
  if [ -n "${DOMAIN:-}" ]; then echo "https://$DOMAIN"; else echo "https://${ip//./-}.sslip.io"; fi
}

case "$CMD" in
  up)
    if ip_of >/dev/null; then echo "Server '$NAME' gibt es schon: $(url_of)"; exit 0; fi
    KEY_ARGS=()
    if [ -f "$SSH_KEY" ]; then
      hcloud ssh-key describe "$NAME-key" >/dev/null 2>&1 \
        || hcloud ssh-key create --name "$NAME-key" --public-key-from-file "$SSH_KEY" >/dev/null
      KEY_ARGS=(--ssh-key "$NAME-key")
    fi
    TMP=$(mktemp); cloud_init > "$TMP"
    echo "→ Lege Server '$NAME' an ($SERVER_TYPE, $LOCATION, Ubuntu 24.04) …"
    hcloud server create --name "$NAME" --type "$SERVER_TYPE" --location "$LOCATION" \
      --image ubuntu-24.04 --user-data-from-file "$TMP" "${KEY_ARGS[@]}" --label app=organizer
    rm -f "$TMP"
    URL=$(url_of)
    echo "→ Warte, bis der Organizer antwortet (meist 2–4 Minuten): $URL"
    for _ in $(seq 1 90); do
      if curl -fsS -o /dev/null --max-time 5 "$URL/login"; then
        echo; echo "✔ Fertig: $URL   (erstes Konto anlegen = Admin)"; exit 0
      fi
      printf "."; sleep 5
    done
    echo; echo "Noch nicht erreichbar. Log ansehen: ssh root@$(ip_of) cat /var/log/organizer-setup.log"; exit 1
    ;;
  status)
    ip_of >/dev/null || { echo "Kein Server '$NAME'."; exit 0; }
    URL=$(url_of)
    echo "Server: $NAME   IP: $(ip_of)   URL: $URL"
    curl -fsS -o /dev/null --max-time 5 "$URL/login" && echo "App: läuft ✔" || echo "App: antwortet (noch) nicht"
    ;;
  update)
    ssh -o StrictHostKeyChecking=accept-new "root@$(ip_of)" \
      "cd /opt/organizer && docker compose pull && docker compose up -d && docker image prune -f"
    ;;
  down)
    ip_of >/dev/null || { echo "Kein Server '$NAME'."; exit 0; }
    hcloud server delete "$NAME"
    hcloud ssh-key delete "$NAME-key" >/dev/null 2>&1 || true
    echo "✔ Server '$NAME' gelöscht. Es entstehen keine weiteren Kosten."
    ;;
  *) sed -n '2,17p' "$0"; exit 1 ;;
esac
