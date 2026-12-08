# Organizer auf einem eigenen Server (z. B. Hetzner)

Hier liegt alles, um den Organizer als **fertiges Paket** auf einem Linux-Server zu betreiben.
Nichts wird auf dem Server gebaut: Er lädt das fertige Docker-Image von GitHub.

| Datei | Wofür |
| --- | --- |
| `docker-compose.yml` | startet App + Datenbank (PostgreSQL) + Caddy (automatisches HTTPS) |
| `Caddyfile` | Webserver-Einstellung: Domain → App |
| `.env.example` | alle Einstellungen mit Erklärung |
| `setup.sh` | erster Start: erzeugt `.env` mit Zufalls-Schlüsseln und startet alles |
| `hetzner.sh` | legt per Hetzner-API einen Server an und zieht den Organizer hoch (oder löscht ihn) |
| `hetzner.ps1`, `organizer.cmd` | dasselbe für Windows ohne Git/WSL: `organizer up` / `down` |

## Wie das Image entsteht

Bei jedem Push auf `main` baut GitHub (`.github/workflows/docker-image.yml`) das Image und legt es ab unter
`ghcr.io/thomascustomsolutions/digitaler-organizer` mit den Tags `latest` und `sha-<commit>`.

**Wichtig, weil das Repo privat ist:** Das Image ist dann zunächst auch privat. Zwei Möglichkeiten:

1. **Image öffentlich machen** (einfachste Variante für die Vorführung): GitHub → dein Profil → *Packages* →
   `digitaler-organizer` → *Package settings* → *Change visibility* → *Public*. Der Quellcode bleibt privat,
   im Image steckt nur die fertig gebaute App (keine Passwörter, die kommen erst über `.env`).
2. **Privat lassen:** Auf GitHub einen Token mit nur dem Recht `read:packages` anlegen
   (*Settings → Developer settings → Personal access tokens (classic)*) und auf dem Server einmal
   `echo <TOKEN> | docker login ghcr.io -u ThomasCustomSolutions --password-stdin` ausführen.
   `hetzner.sh` macht das automatisch, wenn `GHCR_TOKEN` gesetzt ist.

## Variante A: Auf irgendeinem Rechner mit Docker (ohne Claude, ohne Hetzner)

```bash
# Ordner "deploy" auf den Rechner kopieren, dann darin:
./setup.sh                          # öffentlicher Server: Adresse wird <IP>.sslip.io
DOMAIN=localhost ./setup.sh         # nur lokal testen (Browser warnt wegen eigenem Zertifikat)
```

**Update auf die neueste Version (ein Befehl):**

```bash
docker compose pull && docker compose up -d
```

**Zurück auf eine ältere Version:** in `.env` `ORGANIZER_IMAGE=ghcr.io/thomascustomsolutions/digitaler-organizer:sha-<commit>`
setzen und `docker compose up -d`.

Die Daten liegen im Docker-Volume `db-data` und überleben Updates und Neustarts.
`docker compose down -v` löscht sie.

## Variante B: Neuer Hetzner-Server in ~3 Minuten

Einmalig vorbereiten:

1. Konto bei [Hetzner Cloud](https://console.hetzner.cloud) anlegen, ein Projekt erstellen.
2. Im Projekt: *Sicherheit → API-Tokens → Token generieren* (Rechte: Lesen & Schreiben). Den Token gut aufheben.
3. `hcloud` installieren ([Releases](https://github.com/hetznercloud/cli/releases), unter Windows z. B. `winget install hetznercloud.cli`).
   Auf Windows die Skripte in **Git Bash** oder WSL ausführen, oder ohne beides die Windows-Variante unten nutzen.

Dann:

```bash
export HCLOUD_TOKEN=<dein Hetzner-Token>
./deploy/hetzner.sh up          # Server anlegen, warten, URL ausgeben
./deploy/hetzner.sh status      # läuft er?
./deploy/hetzner.sh update      # neuestes Image einspielen (braucht SSH-Schlüssel)
./deploy/hetzner.sh down        # Server löschen → keine Kosten mehr
```

Was dabei passiert: Hetzner startet Ubuntu 24.04 (Typ `cx23`, Standort Nürnberg). Beim ersten Hochfahren
installiert cloud-init Docker, legt die Dateien aus diesem Ordner nach `/opt/organizer` und ruft `setup.sh` auf.
Caddy holt ein HTTPS-Zertifikat für `<IP>.sslip.io`. Danach `https://<IP>.sslip.io` öffnen und das erste Konto
anlegen (wird Admin).

Abgerechnet wird pro Stunde, nur solange der Server existiert (auch ausgeschaltet kostet er). Also nach der
Vorführung `down` nicht vergessen. Falls `cx23` gerade ausverkauft ist: `SERVER_TYPE=cpx22 ./deploy/hetzner.sh up`
oder `LOCATION=fsn1`.

### Unter Windows ohne Git, WSL oder hcloud

`hetzner.ps1` macht dasselbe wie `hetzner.sh`, braucht aber nur die Windows-PowerShell. `organizer.cmd` ruft es auf.
Die beiden Dateien in einen Ordner legen, den Hetzner-Token als `hetzner-token.txt` daneben (oder im Ordner darüber)
speichern, dort eine Eingabeaufforderung öffnen (im Explorer `cmd` in die Adresszeile tippen) und:

```bat
organizer up        &rem Server anlegen, warten, URL ausgeben
organizer status    &rem läuft er? wie viele Server gibt es?
organizer update    &rem neuestes Image einspielen
organizer down      &rem Server löschen, keine Kosten mehr
```

Das Skript holt sich die Dateien aus diesem Ordner (`docker-compose.yml`, `Caddyfile`, `.env.example`, `setup.sh`)
direkt aus dem Repo auf `main` und legt beim ersten `up` einen SSH-Schlüssel unter `%USERPROFILE%\.ssh\id_ed25519` an.
Bei privatem Image zusätzlich einen GitHub-Token (nur `read:packages`) als `github-token.txt` danebenlegen.
Die Token-Dateien stehen in der `.gitignore` und landen nie im Repo.

**Eigene Domain:** A-Record auf die Server-IP setzen, dann `DOMAIN=organizer.example.de ./deploy/hetzner.sh up`.

**Erinnerungen:** laufen auf dem eigenen Server automatisch in der App (jede Minute), ein externer Cron-Dienst
wie bei Render ist nicht nötig.
