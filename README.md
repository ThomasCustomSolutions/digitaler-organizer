# Organizer

Digitaler Organizer zur Selbstorganisation: Termine, Aufgaben, Kontakte und Dokumente an einem Ort.
Läuft im Browser am PC und am Handy und lässt sich dort wie eine App installieren.

## Funktionen

| Bereich | Was geht |
| --- | --- |
| **Nutzerverwaltung** | Anmeldung mit E-Mail oder Benutzername und Passwort (Konten ohne E-Mail möglich, z. B. für Testnutzer), mehrere Nutzer, Rollen *Admin*, *Nutzer* und *Gast*. Admins legen Konten an, vergeben Rollen, setzen Passwörter zurück, sperren oder löschen Konten. Das Konto der Ersteinrichtung ist der *Eigentümer*: Andere Admins können es weder löschen, sperren, herabstufen noch ändern (auch nicht über die API), nur der Eigentümer selbst übergibt die Rolle. Der letzte aktive Admin lässt sich nie entfernen. |
| **Rechte** | Einzelrechte pro Nutzer, vom Admin an- und ausschaltbar: je Bereich *Ansehen*, *Anlegen und bearbeiten* und *Alle verwalten*, dazu *Freigeben*. Standard: Admin darf alles, Nutzer alles außer Rechteverwaltung und Einträge anderer löschen, Gast zunächst nichts. Einträge gehören ihrem Ersteller und können einzeln zum *Lesen* oder *Bearbeiten* freigegeben werden. |
| **Aktivitätsprotokoll** | Nur für Admins (Menüpunkt *Protokoll*): wer wann was angelegt, geändert, gelöscht oder freigegeben hat, dazu Anmeldungen, fehlgeschlagene Anmeldeversuche und Änderungen an Rollen, Rechten und Passwörtern. Filter nach Nutzer, Bereich und Text. Einträge werden 180 Tage aufbewahrt. |
| **Öffentlicher Zugang** | Unter `/oeffentlich` (Link auf der Anmeldeseite) sieht jeder ohne Anmeldung die als öffentlich markierten Termine. |
| **Kalender** | Monatsansicht mit Tagesliste, Termine anlegen, bearbeiten und löschen, ganztägig oder mit Uhrzeit, Ort und Beschreibung, **privat oder öffentlich** (öffentlich = für alle angemeldeten Nutzer und Gäste sichtbar). **Erinnerung** wählbar (zum Beginn bis 1 Woche vorher) und kommt als Push-Nachricht aufs Handy oder den PC. **Serientermine**: täglich, wöchentlich, alle 2 Wochen, monatlich oder jährlich, optional mit Enddatum; die Erinnerung gilt für jeden einzelnen Termin der Serie. **Verknüpfungen:** Kontakte (Teilnehmer) und Dokumente (Unterlagen) lassen sich an Termine hängen; Kontakt- und Dokumentseite zeigen umgekehrt ihre Termine. Jeder sieht nur die Verknüpfungen, die er ohnehin sehen darf. **Geburtstage** aus den Kontakten erscheinen automatisch im Kalender und in „Dein Tag“. **Kalender-Abo (iCal):** In den Einstellungen gibt es einen geheimen Link für Outlook, Apple oder Google Kalender, mit Serien, Erinnerungen und Geburtstagen. **Einzelner Termin exportieren:** Knopf „In Kalender“ auf der Terminseite mit Google Kalender, Outlook.com oder .ics-Datei (Apple, Outlook, Thunderbird). Ein Klick neben den Termin oder Escape führt zurück zum Kalender, bei ungespeicherten Änderungen mit Rückfrage (gilt auch für Aufgaben). |
| **Kontakte** | Anlegen, bearbeiten, löschen, Favoriten. **Suche** über Name, Firma, E-Mail, Telefon, Ort und Notizen, mehrere Suchwörter möglich. Telefonnummern und E-Mails sind direkt antippbar. **Team:** Alle Nutzer der App stehen automatisch mit Funktion, E-Mail und Telefon (pflegt jeder selbst in den Einstellungen) in den Kontakten, mit gemeinsamen Terminen und offenen Aufgaben der Person. |
| **To-do-Listen** | Mehrere Listen, Aufgaben mit **Status** (Offen, In Arbeit, Erledigt), Priorität, Fälligkeit und zuständiger Person. Abhaken mit einem Klick. Überfällige Aufgaben werden rot markiert. **Board-Ansicht** (Kanban): Karten per Maus oder Finger zwischen Offen, In Arbeit und Erledigt ziehen, alternativ mit den Pfeiltasten. |
| **Dashboard** | **„Dein Tag“** ganz oben: kurzer Satz zu heute (Termine, heute fällige und überfällige Aufgaben, nächster Termin) plus Wetter mit 3-Tage-Ausblick von Open-Meteo (Ort in den Einstellungen). Kennzahlen (Termine heute, offene und überfällige Aufgaben, Dokumente), nächste Termine, eigene Aufgaben, zuletzt abgelegte Dokumente, Favoriten-Kontakte, Schnellaktionen. **Nachrichten** aus offenen Feeds von tagesschau.de und Deutschlandfunk, Themen wählt jeder selbst in den Einstellungen. **Anpassbar:** Über „Anpassen“ blendet jeder Nutzer einzelne Bereiche ein und aus, gespeichert im Konto. |
| **Auswertungen** | Eigene Seite mit Zeitraumwahl (7 Tage, 30 Tage, 90 Tage, 1 Jahr): neue und erledigte Aufgaben im Verlauf, Überfällig-Trend, Aufgaben nach Status und Priorität, Termine pro Wochentag. Admins sehen zusätzlich Aktivität und Anmeldungen aus dem Protokoll sowie den Speicher nach Ordnern. Diagramme mit Tooltip und Tabellenansicht, Farben farbenblind-tauglich. Die Demodaten bringen zwölf Wochen Verlauf mit. |
| **REST-API** | Schnittstelle unter `/api/v1` mit persönlichen API-Schlüsseln, Import und Export (CSV/JSON) je Bereich, API-Rechte je Bereich und Nutzer (Standard nur Admins), Swagger-Doku unter `/api/docs`. Siehe Abschnitt *REST-API*. |
| **Globale Suche** | Suchfeld oben in jeder Seite (am Handy die Lupe) durchsucht Termine, Aufgaben, Team, Kontakte und Dokumente auf einmal, natürlich nur, was man sehen darf. |
| **Darstellung** | Umschalter im Profilmenü und in den Einstellungen: System, Hell, Dunkel und **Linovation** (nach der Visitenkarte von Linovation: fast schwarzes Nachtblau, silberne Überschriften, orange Akzente, blau leuchtende Kanten; ohne Firmenlogo). Die Wahl wird im Browser gespeichert. Alte Einstellungen („Cockpit“, „Augenkrebs“) werden automatisch umgestellt. |
| **Dokumente** | Hochladen (mehrere Dateien, bis 20 MB), Ordner (z. B. `Finanzen/2026`) und Schlagwörter, **Suche** nach Name, Beschreibung, Ordner und Schlagwort, Vorschau für Bilder, PDFs, Textdateien und CSV-Tabellen, Download. |

## Technik

| Baustein | Wahl | Warum |
| --- | --- | --- |
| Framework | **Next.js 16** (App Router) mit **TypeScript** | Frontend und Backend in einem Projekt, Server Components laden Daten direkt auf dem Server, Server Actions ersetzen eine eigene REST-API. |
| Oberfläche | **Tailwind CSS 4**, Icons von **lucide** | Responsive ohne eigene CSS-Dateien. Am Handy gibt es eine untere Navigationsleiste, am PC eine Seitenleiste. Hell- und Dunkelmodus folgen dem System oder werden manuell gewählt. |
| Datenbank | **PostgreSQL** mit **Prisma 7** | Relationale Daten (Nutzer, Freigaben) passen gut zu SQL, Prisma liefert typsichere Abfragen und Migrationen. |
| Anmeldung | **Better Auth** mit Admin-Plugin | Sichere Passwort-Speicherung, Sitzungen und Rollenverwaltung, ohne das selbst bauen zu müssen. |
| Erinnerungen | **Web Push** (VAPID) und **Service Worker** | Benachrichtigungen kommen auch an, wenn die App geschlossen ist. |
| App-Installation | **PWA** (Manifest, Service Worker, Offline-Seite) | Auf dem Handy über „Zum Home-Bildschirm“ installierbar. |
| Dateiablage | Datenbank (Standard) oder **S3-kompatibel** | Funktioniert auch bei Hostern ohne dauerhafte Festplatte. |
| Betrieb | **Docker**, Blueprint für **Render** | Ein Image für lokal und online. |

## Aufbau

```
prisma/
  schema.prisma          Datenmodell (Nutzer, Termine, Kontakte, Listen, Aufgaben, Dokumente, Freigaben)
  migrations/            SQL-Migrationen
  seed.ts                Demodaten für die Vorstellung
src/
  app/
    (auth)/              Anmeldung und Ersteinrichtung (ohne Login erreichbar)
    (app)/               Alles hinter dem Login, mit gemeinsamem Layout und Navigation
      page.tsx           Dashboard
      kalender/          Monatsansicht, Termin anlegen und bearbeiten
      aufgaben/          Listen und Aufgaben
      kontakte/          Liste mit Suche, Detail, Formular
      dokumente/         Ablage mit Ordnern, Schlagwörtern und Suche
      admin/nutzer/      Nutzerverwaltung und Einzelrechte (nur Admins)
    oeffentlich/         Öffentliche Termine ohne Anmeldung
    (auth)/passwort-*    Passwort vergessen und neu setzen
      einstellungen/     Profil, Passwort, Push-Benachrichtigungen
    api/
      auth/              Endpunkte von Better Auth
      dokumente/[id]/    Datei-Download mit Rechteprüfung
      cron/reminders/    Auslöser für Erinnerungen (für externe Zeitplan-Dienste)
    manifest.ts          PWA-Manifest
  components/            Wiederverwendbare Oberflächen-Bausteine
  lib/                   Datenbank, Anmeldung, Formatierung
  server/                Rechte (access.ts), Freigaben, Push, Erinnerungen, Dateiablage
  proxy.ts               Leitet nicht angemeldete Aufrufe zur Anmeldung um
  instrumentation.ts     Startet beim Serverstart die Erinnerungs-Schleife (jede Minute)
public/sw.js             Service Worker (Push, Offline-Seite)
```

**So fließen die Daten:** Seiten sind Server Components und lesen direkt aus der Datenbank. Jede Abfrage filtert mit
`canSee(nutzer, bereich)` bzw. `canEdit(nutzer, bereich)` aus `src/server/access.ts`, sodass man nur sieht, was einem
gehört oder freigegeben wurde und wofür man das Recht hat. Die Rechte selbst stehen in `src/lib/permissions.ts`. Änderungen laufen über Server Actions (`actions.ts` je Bereich), die Eingaben mit **zod** prüfen
und die Rechte erneut kontrollieren.

**So funktionieren Erinnerungen:** Beim Speichern eines Termins wird der Erinnerungszeitpunkt berechnet
(`reminderAt`). Jede Minute sucht `processDueReminders()` fällige Erinnerungen, markiert sie als versendet und
schickt eine Push-Nachricht an alle Geräte des Eigentümers und der Personen, mit denen der Termin geteilt ist.

## REST-API (Import und Export)

Andere Programme (Excel, Power Automate, Skripte) greifen über `/api/v1` auf die Daten zu. Doku zum Ausprobieren: `/api/docs` (Swagger UI, automatisch aus `src/server/api/resources.ts` erzeugt), Beschreibung als `/api/v1/openapi.json`.

- **Schlüssel:** Einstellungen → API-Schlüssel. Nur lesen oder auch schreiben, mit Ablaufdatum, jederzeit widerrufbar. Gespeichert wird nur der SHA-256-Hash. Header: `Authorization: Bearer org_…`.
- **Rechte:** API-Recht je Bereich (Termine, Aufgaben und Listen, Kontakte, Dokumente, Räume; lesen/exportieren bzw. schreiben/importieren). Standard: nur Admins. Nutzer und Gäste bekommen es per Einzelrecht unter Nutzerverwaltung → Rechte. Die normalen Datenrechte gelten zusätzlich.
- **Bereiche:** `kontakte`, `termine`, `listen`, `aufgaben`, `dokumente` (Upload per multipart, Datei unter `/dokumente/{id}/datei`), `raeume`. Je Bereich: auflisten (Suche, Filter, Seiten), lesen, anlegen, ändern (PATCH), löschen.
- **Export/Import:** `GET /{bereich}/export?format=csv|json`, `POST /{bereich}/import` (JSON-Array, CSV oder Datei). Bekannte `id` = aktualisieren, sonst neu anlegen; Fehler je Zeile. Dasselbe per Knopf unter Einstellungen → Export und Import.
- **Schutz:** 120 Anfragen pro Minute und Schlüssel (`API_RATE_LIMIT`), jede Aktion im Aktivitätsprotokoll mit „(API: Schlüsselname)“.
- **Vorführung:** `scripts/api-demo.ps1 -Key org_…` (PowerShell).

## Lokal starten

Voraussetzungen: Node.js 22 und PostgreSQL (oder Docker).

```bash
cp .env.example .env          # Werte eintragen (siehe Kommentare)
npx web-push generate-vapid-keys   # Schlüssel in .env übernehmen
npm install
npm run db:migrate            # Tabellen anlegen
npm run db:seed               # optional: Demodaten (admin@demo.de, anna@demo.de, gast@demo.de, alle demo1234)
npm run dev                   # http://localhost:3000
```

Ohne Demodaten führt der erste Aufruf zur **Ersteinrichtung**, in der das erste Admin-Konto angelegt wird.

Mit Docker geht alles in einem Schritt: `docker compose up --build`

**Eigener Server / Hetzner:** fertiges Image, HTTPS und Ein-Befehl-Update, siehe [`deploy/README.md`](deploy/README.md).

**Tests:** `npm run typecheck`, `npm run lint` und ein Ende-zu-Ende-Test mit Playwright gegen eine leere
Datenbank: `npx playwright install chromium && BASE_URL=http://localhost:3000 npm run test:e2e`
(dafür vorher `npm i -D playwright`).

## Online stellen (Render)

1. Repository auf GitHub pushen.
2. Bei [render.com](https://render.com) anmelden, **New → Blueprint** wählen und das Repository verbinden.
   Render liest `render.yaml` und legt Web-Service und Datenbank an.
3. Beim Anlegen nach `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` gefragt: lokal mit
   `npx web-push generate-vapid-keys` erzeugen und eintragen.
4. Nach dem ersten Deploy die App-Adresse öffnen und das Admin-Konto anlegen.
   Optional Demodaten: im Render-Dashboard die *External Database URL* kopieren und lokal
   `DATABASE_URL="…" npm run db:seed` ausführen.
5. **Zeitplan für Erinnerungen:** Im kostenlosen Tarif schläft die App nach 15 Minuten ohne Aufrufe.
   Bei [cron-job.org](https://cron-job.org) (kostenlos) einen Job anlegen, der alle 5 Minuten
   `https://<deine-app>.onrender.com/api/cron/reminders?key=<CRON_SECRET>` aufruft.
   Den Wert von `CRON_SECRET` findest du im Render-Dashboard unter *Environment*.
   Der Aufruf hält die App wach und verschickt fällige Erinnerungen.

Hinweise zum kostenlosen Tarif: Die Datenbank wird nach 30 Tagen gelöscht, und nach einer Ruhepause dauert der erste
Aufruf etwa eine Minute. Für den Dauerbetrieb lohnt sich der kleinste bezahlte Tarif.

## Passwort vergessen

- **Per E-Mail:** Auf der Anmeldeseite „Passwort vergessen?“ anklicken. Der Link ist 1 Stunde gültig und nur einmal
  nutzbar. Danach werden alle Sitzungen des Kontos abgemeldet. Für den Versand brauchst du ein kostenloses
  [Brevo](https://www.brevo.com)-Konto: dort die Absenderadresse bestätigen, unter *SMTP & API → API Keys* einen
  Schlüssel erzeugen und bei Render `BREVO_API_KEY` und `MAIL_FROM` (die bestätigte Adresse) eintragen.
  SMTP, zum Beispiel Gmail, geht nicht, weil Render im kostenlosen Tarif die Mail-Ports blockt.
- **Konten ohne E-Mail:** Bei „Passwort vergessen?“ den Benutzernamen eingeben. Die Anfrage geht an die Admins
  (Push-Nachricht, Hinweis oben auf jeder Seite und in der Nutzerverwaltung, höchstens einmal pro Stunde). Der Admin
  setzt ein Einmal-Passwort (wird zufällig erzeugt) und gibt es persönlich weiter. Beim nächsten Login muss der Nutzer
  ein eigenes Passwort wählen, vorher kommt er nirgends hin. Die Antwort auf der Seite ist immer gleich, sie verrät
  also nicht, ob es ein Konto gibt.
- **Durch einen Admin:** In der Nutzerverwaltung über das Schlüssel-Symbol ein neues Passwort setzen, wahlweise als
  Einmal-Passwort.
- **Notfall (Admin ausgesperrt):** Bei Render `ADMIN_RESET_EMAIL` und `ADMIN_RESET_PASSWORD` setzen. Beim nächsten Start
  bekommt das Konto dieses Passwort und Admin-Rechte. Mit zusätzlich `ADMIN_RESET_OWNER=1` wird es auch Eigentümer.
  **Danach die Variablen sofort wieder löschen**, sonst wird das Passwort bei jedem Neustart erneut gesetzt.

## Push auf dem iPhone

iOS zeigt Push-Nachrichten nur für installierte Web-Apps: In Safari **Teilen → Zum Home-Bildschirm**, die App von dort
öffnen und unter *Einstellungen → Benachrichtigungen aktivieren*. Android und Desktop-Browser brauchen das nicht.

## Annahmen

- Oberfläche auf Deutsch, Zeitzone `Europe/Berlin` (über `TZ` änderbar).
- Kleine Nutzergruppe (Familie, Team). Alle aktiven Nutzer sehen sich gegenseitig im Freigabe-Dialog.
- Neue Konten legt nur ein Administrator an. Eine offene Registrierung gibt es bewusst nicht.
- Wetter: Standardort ist Berlin, jeder Nutzer kann ihn in den Einstellungen ändern oder das Wetter ausblenden. Open-Meteo ist kostenlos und braucht keinen API-Schlüssel.
- Serientermine werden als ein Eintrag gespeichert und erst bei der Anzeige aufgefächert. Eine Änderung gilt deshalb immer für die ganze Serie.

## Hilfsmittel

Erstellt mit Unterstützung von **Claude** (Anthropic) als KI-Programmierassistent.

## Changelog pflegen

Die Seite „Changelog“ in der App liest `CHANGELOG.json` (neueste Version oben, Texte Deutsch und Englisch).
Bei jedem Update:

1. `npm run changelog:entwurf` zeigt einen Entwurf aus den Commits seit dem letzten Changelog-Eintrag,
   `npm run changelog:entwurf -- --einfuegen` (oder `-- --einfuegen --patch` für reine Fehlerbehebungen) trägt ihn ein und setzt die Version in `package.json`.
2. Texte kürzen, für Nutzer formulieren und die englischen „TODO“ ersetzen.
3. Zusammen mit dem Update committen.
