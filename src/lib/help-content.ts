/**
 * Texte für den Hilfe-Knopf (?) oben rechts. Je Seite ein kurzer Satz und ein paar
 * Stichpunkte, auf Deutsch und Englisch. Die Datei wird erst geladen, wenn jemand
 * die Hilfe öffnet, damit sie die Seiten nicht langsamer macht.
 * Bei neuen Funktionen bitte hier mitpflegen.
 */
import type { HelpKey } from "@/lib/help";

export type HelpText = { title: string; intro: string; points: string[] };

export const HELP: Record<HelpKey, { de: HelpText; en: HelpText }> = {
  uebersicht: {
    de: {
      title: "Übersicht",
      intro: "Deine Startseite: alles Wichtige für heute auf einen Blick.",
      points: [
        "„Dein Tag“, Wetter, nächste Termine, offene Aufgaben, Favoriten, zuletzt abgelegte Dokumente und Nachrichten.",
        "Termine, die gerade laufen, zeigen „Jetzt“. Rot heißt: beginnt in weniger als 15 Minuten.",
        "Die Kacheln „Offene Aufgaben“, „Überfällige Aufgaben“ und „In Arbeit“ zählen dieselben Aufgaben wie „Meine Aufgaben“ (dir zugewiesen oder frei in deinen bzw. mit dir geteilten Listen) und öffnen genau diese Aufgaben.",
        "Termine auf der Übersicht: deine eigenen, mit dir geteilten und öffentliche. Alle Termine des Teams siehst du als Admin im Kalender.",
        "Admins: Unter „Anpassen“ › „Aufgaben auf der Übersicht“ stellt „Alles“ die drei Aufgaben-Kacheln und den Bereich „Meine Aufgaben“ auf alle Aufgaben des Teams um, „Nur ich“ wieder auf deine eigenen. Der Bereich heißt dann „Alle Aufgaben“ und zeigt Liste und Zuständige. Eigene Auswertungen bleiben davon unberührt.",
        "„Anpassen“: Bereiche ein- und ausblenden. „Anordnen“: Bereiche am Griff verschieben, Größe K/M/G wählen, rotes X blendet aus. „Zurücksetzen“ stellt Reihenfolge und Größen wieder auf Standard (ausgeblendete Bereiche bleiben aus).",
        "„Schnellaktionen“ (neuer Termin, Aufgabe, Kontakt, Dokument) stehen standardmäßig direkt unter „Dein Tag“ und nutzen die ganze Breite. Darunter folgen Kennzahlen neben Wetter, dann nächste Termine neben „Meine Aufgaben“.",
        "Gespeicherte eigene Auswertungen holst du unter „Anpassen“ › „Eigene Auswertungen“ auf die Übersicht. Sie lassen sich wie alle Bereiche verschieben und in der Größe ändern, „Öffnen“ führt zur Auswertung.",
        "„Big Screen“ zeigt die Übersicht im Vollbild, z. B. für einen Bildschirm im Büro.",
        "Wetter: aktuelle Temperatur mit Wind und Luftfeuchte, darunter die nächsten Tage mit Höchst- und Tiefstwert und Regen (Wahrscheinlichkeit oder Menge). Unten steht die Quelle (Open-Meteo oder Deutscher Wetterdienst). Den Ort stellst du unter Einstellungen › Übersicht ein.",
        "Die Seite aktualisiert sich jede Minute von selbst.",
      ],
    },
    en: {
      title: "Dashboard",
      intro: "Your start page: everything important for today at a glance.",
      points: [
        "“Your day”, weather, upcoming events, open tasks, favourites, recently filed documents and news.",
        "Events in progress show “Now”. Red means: starts in less than 15 minutes.",
        "The “Open tasks”, “Overdue tasks” and “In progress” tiles count the same tasks as “My tasks” (assigned to you or unassigned in your own or shared lists) and open exactly those tasks.",
        "Events on the dashboard: your own, shared with you and public ones. As an admin you see all of the team's events in the calendar.",
        "Admins: under “Customize” › “Tasks on the dashboard”, “Everything” changes the three task tiles and the “My tasks” section to all of the team's tasks, “Only me” back to your own. The section is then called “All tasks” and shows list and assignees. Custom reports are not affected.",
        "“Customize”: show or hide sections. “Arrange”: move sections by their handle, choose size S/M/L, the red X hides a section. “Reset” restores the default order and sizes (hidden sections stay hidden).",
        "“Quick actions” (new event, task, contact, document) sit directly below “Your day” by default and use the full width. Below them come key figures next to the weather, then upcoming events next to “My tasks”.",
        "Put saved custom reports on the dashboard under “Customize” › “Custom reports”. Like every section they can be moved and resized, “Open” leads to the report.",
        "“Big screen” shows the dashboard full screen, e.g. for a screen in the office.",
        "Weather: current temperature with wind and humidity, below that the next days with high, low and rain (probability or amount). The source (Open-Meteo or the German Weather Service) is shown at the bottom. Set the location under Settings › Dashboard.",
        "The page refreshes itself every minute.",
      ],
    },
  },
  kalender: {
    de: {
      title: "Kalender",
      intro: "Hier siehst und planst du deine Termine.",
      points: [
        "Ansicht oben wählen: Tag, Woche, 2 Wochen oder Monat. „Heute“ springt zurück, die Pfeile blättern.",
        "In der Tagesansicht stehen die Uhrzeiten links. Klick auf eine Stunde legt dort einen Termin an, die rote Linie zeigt die aktuelle Zeit.",
        "Ein Klick auf einen Termin öffnet ihn direkt, in jeder Ansicht. Ein Klick auf eine freie Stelle im Tag zeigt rechts (am Handy darunter) alle Termine dieses Tages.",
        "Farben zeigen die Kategorie (Online, Kunde, Präsenz, Urlaub, Privat). Krone = du organisierst, Haken = du nimmst teil.",
        "Geburtstage deiner Kontakte und Kollegen erscheinen automatisch.",
        "Ausgeblendete Termine lassen sich oben wieder anzeigen oder verbergen.",
        "„Räume“ zeigt die Raumbelegung, „Protokolle“ die Meetings, für die noch ein Protokoll fehlt.",
      ],
    },
    en: {
      title: "Calendar",
      intro: "This is where you see and plan your events.",
      points: [
        "Choose the view at the top: Day, Week, 2 weeks or Month. “Today” jumps back, the arrows page through.",
        "The day view shows the hours on the left. Click an hour to create an event there; the red line marks the current time.",
        "Clicking an event opens it directly, in every view. Clicking an empty spot in a day lists all its events on the right (below on a phone).",
        "Colours show the category (Online, Customer, In person, Holiday, Private). Crown = you organise it, check mark = you take part.",
        "Birthdays of your contacts and colleagues appear automatically.",
        "Hidden events can be shown or concealed again at the top.",
        "“Rooms” shows room bookings, “Minutes” the meetings that still need minutes.",
      ],
    },
  },
  termin: {
    de: {
      title: "Termin",
      intro: "Alle Angaben zu einem Termin, mit Beteiligten, Anhängen und Protokoll.",
      points: [
        "Unter „Beteiligte“ stehen Organisator und Teilnehmer, jeweils mit E-Mail- und Anruf-Knopf.",
        "„Termin bearbeiten“ ändert den Termin, „Termin löschen“ entfernt ihn. Wer nur Leserechte hat, sieht die Angaben ohne Bearbeiten.",
        "„Für mich ausblenden“ versteckt den Termin nur in deinem Kalender, für andere bleibt er.",
        "Mit dem Export-Knopf übernimmst du den Termin in Google, Outlook oder als .ics-Datei.",
        "Ist ein Protokoll nötig, legt „Protokoll anlegen“ ein vorausgefülltes Dokument an und öffnet es zum Schreiben.",
        "„Zurück“, Escape oder Klick daneben führt zurück zum Kalender.",
      ],
    },
    en: {
      title: "Event",
      intro: "All details of an event, with people involved, attachments and minutes.",
      points: [
        "“People involved” lists organiser and participants, each with an email and call button.",
        "“Edit event” changes the event, “Delete event” removes it. With read-only access you see the details without editing.",
        "“Hide for me” hides the event only in your calendar; others still see it.",
        "Use the export button to add the event to Google, Outlook or as an .ics file.",
        "If minutes are required, “Create minutes” creates a prefilled document and opens it for writing.",
        "“Back”, Escape or clicking beside it returns to the calendar.",
      ],
    },
  },
  terminNeu: {
    de: {
      title: "Neuer Termin",
      intro: "Hier legst du einen Termin an.",
      points: [
        "Titel, Beginn und Ende angeben. Das Ende wandert mit, wenn du den Beginn verschiebst. „Ganztägig“ für Termine ohne Uhrzeit.",
        "Wiederholung wählen, z. B. täglich, werktags, wöchentlich oder „Monatlich …“ mit eigenem kleinen Fenster. Ohne Enddatum endet eine Serie nach einem Jahr.",
        "Erinnerung als Push-Nachricht aufs Handy oder den PC, auch mit eigener Vorlaufzeit.",
        "Kategorie, Ort, Raum (freie Räume werden vorgeschlagen) und ein Meeting-Link, z. B. für Teams.",
        "Teilnehmer, Kontakte und Dokumente anhängen. „Öffentlich“ zeigt den Termin auch ohne Anmeldung.",
        "Häkchen „Protokoll nötig“, wenn zu dem Meeting ein Protokoll geschrieben werden soll.",
      ],
    },
    en: {
      title: "New event",
      intro: "This is where you create an event.",
      points: [
        "Enter title, start and end. The end moves along when you change the start. “All day” for events without a time.",
        "Choose a repeat, e.g. daily, weekdays, weekly or “Monthly …” with its own small window. Without an end date a series ends after one year.",
        "Reminder as push notification on your phone or PC, also with your own lead time.",
        "Category, place, room (free rooms are suggested) and a meeting link, e.g. for Teams.",
        "Attach participants, contacts and documents. “Public” shows the event even without signing in.",
        "Tick “Minutes required” if minutes should be written for the meeting.",
      ],
    },
  },
  raeume: {
    de: {
      title: "Räume",
      intro: "Belegung der Besprechungsräume für einen Tag.",
      points: [
        "Grün heißt frei, belegte Zeiten zeigen den Termin.",
        "Mit den Pfeilen und „Heute“ wechselst du den Tag.",
        "Über das Plus legst du direkt einen Termin in diesem Raum an.",
        "Räume anlegen und löschen dürfen nur Admins. Beim Löschen bleiben die Termine erhalten, nur ohne Raum.",
      ],
    },
    en: {
      title: "Rooms",
      intro: "Room bookings for one day.",
      points: [
        "Green means free, booked times show the event.",
        "Use the arrows and “Today” to change the day.",
        "The plus creates an event in that room directly.",
        "Only admins can add and delete rooms. Deleting keeps the events, just without a room.",
      ],
    },
  },
  meetingProtokolle: {
    de: {
      title: "Meeting-Protokolle",
      intro: "Vergangene Meetings, bei denen „Protokoll nötig“ angehakt ist.",
      points: [
        "Filter nach Status (offen, erledigt, alle) und Zeitraum.",
        "„Protokoll anlegen“ erstellt ein vorausgefülltes Dokument unter Dokumente „Für alle“ und hängt es an den Termin.",
        "„Erledigt“ hakt ein Meeting ab, „Wieder offen“ macht das rückgängig.",
      ],
    },
    en: {
      title: "Meeting minutes",
      intro: "Past meetings marked “Minutes required”.",
      points: [
        "Filter by status (open, done, all) and period.",
        "“Create minutes” creates a prefilled document under Documents “For everyone” and attaches it to the event.",
        "“Done” ticks off a meeting, “Reopen” undoes that.",
      ],
    },
  },
  aufgaben: {
    de: {
      title: "Aufgaben",
      intro: "Deine To-do-Listen mit Status, Fälligkeit und Zuständigen.",
      points: [
        "Oben die Liste wählen oder „Alle Listen“ für alle Aufgaben, die du sehen darfst. Am PC blendet der Knopf vor dem Listennamen die Listen links aus und wieder ein, das bleibt gespeichert.",
        "„Tabelle“ oder „Board“: Im Board ziehst du Aufgaben zwischen Offen, In Arbeit und Erledigt.",
        "Filter wie Offen, In Arbeit, Heute, 7 Tage, Überfällig, Meine oder Nicht zugewiesen. Überfällige Aufgaben sind rot. Liste und Filter bleiben erhalten, auch wenn du zwischendurch andere Seiten öffnest.",
        "Kommst du über eine Kachel der Übersicht hierher, steht vorne „Nur meine“: Es werden nur deine Aufgaben gezeigt. Das X davor zeigt wieder alle.",
        "In der Tabelle sortiert ein Klick auf den Spaltenkopf. Den Kopf ziehen verschiebt die Spalte (Tastatur: Alt + Pfeil), am Rand ziehst du die Breite. „Spalten zurücksetzen“ stellt beides wieder her. Erledigt hakst du vorne ab, „In Arbeit“ steht am Titel und wird über die Aufgabe oder das Board gesetzt. Auf dem Handy erscheinen die Aufgaben als Karten, sortiert wird dort über „Sortieren“.",
        "„Neue Aufgabe“ oben rechts. Du selbst bist dort schon als zuständig angehakt, den Haken kannst du entfernen. Aufgaben lassen sich mehreren Personen zuweisen, sie bekommen dann automatisch Zugriff.",
        "Der Stift neben dem Listennamen benennt die Liste um. Einen Namen, den es bei dir schon gibt, lehnt die App ab.",
        "Listen teilen (lesen oder bearbeiten) und löschen. Gelöschte Listen lassen sich 30 Tage lang wiederherstellen (Pfeil). Das rote X daneben entfernt eine gelöschte Liste sofort endgültig.",
      ],
    },
    en: {
      title: "Tasks",
      intro: "Your to-do lists with status, due date and assignees.",
      points: [
        "Choose a list at the top, or “All lists” for every task you can see. On a computer, the button in front of the list name hides and shows the lists on the left; this is remembered.",
        "“Table” or “Board”: on the board you drag tasks between Open, In progress and Done.",
        "Filters such as Open, In progress, Today, 7 days, Overdue, Mine or Unassigned. Overdue tasks are red. The list and filter stay selected when you visit other pages in between.",
        "If you come here from a dashboard tile, “Only mine” is shown first: only your tasks are listed. Its X shows all of them again.",
        "In the table, click a column header to sort. Drag the header to move the column (keyboard: Alt + arrow) and drag its edge to change the width. “Reset columns” restores both. Tick a task at the front to mark it done; “In progress” is shown next to the title and is set in the task or on the board. On a phone, tasks appear as cards; sort them with “Sort”.",
        "“New task” at the top right. You are already ticked as assignee; you can untick yourself. Tasks can be assigned to several people, who then get access automatically.",
        "The pencil next to the list name renames the list. A name you already use is rejected.",
        "Share lists (read or edit) and delete them. Deleted lists can be restored for 30 days (arrow). The red X next to it removes a deleted list permanently right away.",
      ],
    },
  },
  aufgabe: {
    de: {
      title: "Aufgabe",
      intro: "Eine einzelne Aufgabe mit allen Angaben.",
      points: [
        "Titel, Beschreibung, Status, Priorität, Fälligkeit und Zuständige ändern und speichern.",
        "Dateien direkt hochladen oder aus deinen Ordnern anhängen.",
        "Hast du nur Leserechte für die Liste, kannst du nichts ändern.",
        "„Zurück“, Escape oder Klick daneben führt genau in die Ansicht zurück, aus der du kamst: gleiche Liste, Tabelle oder Board und gleicher Filter. Speichern und Löschen ebenso.",
      ],
    },
    en: {
      title: "Task",
      intro: "A single task with all its details.",
      points: [
        "Change title, description, status, priority, due date and assignees, then save.",
        "Upload files directly or attach them from your folders.",
        "If you only have read access to the list, you can't change anything.",
        "“Back”, Escape or clicking beside it returns to exactly the view you came from: same list, table or board and same filter. Saving and deleting do the same.",
      ],
    },
  },
  kontakte: {
    de: {
      title: "Kontakte",
      intro: "Deine Adressbuch-Einträge und alle Kolleginnen und Kollegen als „Team“.",
      points: [
        "Oben umschalten zwischen Alle, Favoriten, Team und Kontakte. Die Suche findet Name, Firma, Ort oder PLZ.",
        "„Filter“ öffnet den Baukasten: Feld wählen (z. B. Vorname, Ort, Telefon), Vergleich (enthält, beginnt mit, ist genau …) und Wert eingeben. Mehrere Bedingungen lassen sich kombinieren.",
        "„Als Schnellfilter speichern“ legt daraus einen eigenen Knopf an, z. B. „Alle Kurts“ oder „Vorwahl 0234“. Stift am aktiven Schnellfilter = bearbeiten, X = löschen.",
        "Mit den Knöpfen in jeder Zeile schreibst du direkt eine E-Mail oder rufst an.",
        "Stern = Favorit. Favoriten sind persönlich (jeder hat seine eigenen) und stehen oben und auf der Übersicht.",
        "„Neuer Kontakt“ oben rechts. Doppelte Kontakte werden erkannt.",
        "Kontakte sind privat, bis du sie für andere freigibst.",
      ],
    },
    en: {
      title: "Contacts",
      intro: "Your address book and all colleagues as “Team”.",
      points: [
        "Switch at the top between All, Favourites, Team and Contacts. Search finds name, company, city or postcode.",
        "“Filter” opens the builder: pick a field (e.g. first name, city, phone), a comparison (contains, starts with, is exactly …) and enter a value. Several conditions can be combined.",
        "“Save as quick filter” turns it into your own button, e.g. “All Kurts” or “Area code 0234”. Pencil on the active quick filter = edit, X = delete.",
        "Use the buttons on each row to send an email or call right away.",
        "Star = favourite. Favourites are personal (everyone has their own) and appear at the top and on the dashboard.",
        "“New contact” at the top right. Duplicate contacts are detected.",
        "Contacts are private until you share them.",
      ],
    },
  },
  kontakt: {
    de: {
      title: "Kontakt",
      intro: "Alle Angaben zu einem Kontakt.",
      points: [
        "E-Mail- und Anruf-Knopf, Adresse, Firma, Geburtstag und Notizen.",
        "Stern markiert den Kontakt als Favorit.",
        "„Bearbeiten“ ändert die Angaben. Über Teilen gibst du den Kontakt zum Lesen oder Bearbeiten frei.",
        "Termine, an denen der Kontakt hängt, stehen darunter.",
        "„Zurück“, Escape oder Klick daneben führt zur Liste zurück.",
      ],
    },
    en: {
      title: "Contact",
      intro: "All details of a contact.",
      points: [
        "Email and call button, address, company, birthday and notes.",
        "The star marks the contact as a favourite.",
        "“Edit” changes the details. Sharing lets others read or edit the contact.",
        "Events the contact is linked to are listed below.",
        "“Back”, Escape or clicking beside it returns to the list.",
      ],
    },
  },
  kontaktNeu: {
    de: {
      title: "Neuer Kontakt",
      intro: "Hier legst du einen Kontakt an.",
      points: [
        "Nur der Name ist Pflicht, alles andere ist freiwillig.",
        "Gibt es schon einen Kontakt mit gleicher E-Mail oder gleichem Namen bei gleicher Firma, erscheint ein Hinweis.",
        "Mit Geburtstag erscheint der Kontakt jedes Jahr im Kalender.",
      ],
    },
    en: {
      title: "New contact",
      intro: "This is where you create a contact.",
      points: [
        "Only the name is required, everything else is optional.",
        "If a contact with the same email, or the same name at the same company, already exists, you see a notice.",
        "With a birthday, the contact appears in the calendar every year.",
      ],
    },
  },
  team: {
    de: {
      title: "Teammitglied",
      intro: "Das Profil einer Kollegin oder eines Kollegen.",
      points: [
        "Kontaktdaten, die die Person für das Team freigegeben hat, mit E-Mail- und Anruf-Knopf.",
        "„Gemeinsame Termine“ zeigt Termine, an denen ihr beide beteiligt seid, dazu offene Aufgaben der Person.",
        "Stern markiert die Person als Favorit.",
        "Dein eigenes Profil bearbeitest du über „Meine Daten bearbeiten“ (Einstellungen).",
      ],
    },
    en: {
      title: "Team member",
      intro: "A colleague's profile.",
      points: [
        "Contact details the person shares with the team, with email and call button.",
        "“Shared events” shows events you are both part of, plus the person's open tasks.",
        "The star marks the person as a favourite.",
        "You edit your own profile with “Edit my details” (settings).",
      ],
    },
  },
  dokumente: {
    de: {
      title: "Dokumente",
      intro: "Dateien in Ordnern ablegen und schnell wiederfinden.",
      points: [
        "Links der Ordnerbaum mit Unterordnern, oben der Pfad. Ordner anlegen, umbenennen, verschieben oder löschen (Inhalt rutscht eine Ebene hoch).",
        "„Neues Dokument“ oder Dateien einfach auf die Seite ziehen. Erlaubt sind übliche Büro-, Bild- und Textdateien.",
        "Dateien markieren, um sie als ZIP herunterzuladen oder in einen anderen Ordner zu verschieben. Ganze Ordner gibt es auch als ZIP.",
        "Zwei Ablagen: „Meine Dokumente“ (privat, Standard, mit Ordnern) und „Für alle“ (alle Nutzer sehen die Datei, nur du änderst sie). Die Ablage wählst du beim Hochladen und später in der Datei.",
        "Dazu „Mit mir geteilt“ (einzeln freigegebene Dateien anderer) und „Vorlagen“ (zentrale Vorlagen für alle).",
        "Suchen nach Name und Schlagwörtern in allen Ordnern.",
      ],
    },
    en: {
      title: "Documents",
      intro: "File documents in folders and find them again quickly.",
      points: [
        "The folder tree with subfolders is on the left, the path at the top. Create, rename, move or delete folders (contents move up one level).",
        "“New document”, or simply drag files onto the page. Common office, image and text files are allowed.",
        "Select files to download them as ZIP or move them to another folder. Whole folders can be downloaded as ZIP too.",
        "Two storage areas: “My documents” (private, the default, with folders) and “For everyone” (all users see the file, only you change it). Choose when uploading and later in the file.",
        "Plus “Shared with me” (files others shared with you individually) and “Templates” (central templates for everyone).",
        "Search by name and tags across all folders.",
      ],
    },
  },
  dokument: {
    de: {
      title: "Dokument",
      intro: "Vorschau und Angaben zu einer Datei.",
      points: [
        "Bilder, PDFs, Text- und CSV-Dateien werden direkt angezeigt. Sonst „Öffnen“ oder „Herunterladen“.",
        "Markdown-Dateien (.md, z. B. Protokolle) erscheinen formatiert mit Überschriften, Listen und Tabellen. „Quelltext“ zeigt den reinen Text.",
        "Textdateien wie Protokolle bearbeitest du mit „Text bearbeiten“ direkt in der App.",
        "„Neue Version“ ersetzt die Datei durch eine neuere Fassung. Name, Ablage, Freigaben und Verknüpfungen zu Terminen und Aufgaben bleiben. Das darf, wer die Datei bearbeiten darf (bei „Für alle“ der Besitzer und Admins).",
        "Unter „Versionen“ stehen bis zu 10 ältere Fassungen mit Datum und Person. Du kannst sie herunterladen oder wiederherstellen. Wiederherstellen legt sie als neue Version an, die aktuelle bleibt im Verlauf.",
        "Teilen gibt die Datei für andere frei. Vorlagen kannst du „In meine Dokumente kopieren“.",
        "Darunter steht, an welche Termine und Aufgaben die Datei angehängt ist.",
      ],
    },
    en: {
      title: "Document",
      intro: "Preview and details of a file.",
      points: [
        "Images, PDFs, text and CSV files are shown directly. Otherwise use “Open” or “Download”.",
        "Markdown files (.md, e.g. minutes) are shown formatted with headings, lists and tables. “Source” shows the plain text.",
        "Text files such as minutes can be edited right in the app with “Edit text”.",
        "“New version” replaces the file with a newer one. Name, location, sharing and links to events and tasks stay the same. Anyone who may edit the file can do this (for “For everyone” the owner and admins).",
        "“Versions” lists up to 10 older files with date and person. You can download or restore them. Restoring saves it as a new version, the current one stays in the history.",
        "Sharing makes the file available to others. Templates can be copied with “Copy to my documents”.",
        "Below you see which events and tasks the file is attached to.",
      ],
    },
  },
  auswertungen: {
    de: {
      title: "Auswertungen",
      intro: "Fertige Diagramme unter „Standard“, eigene Zusammenstellungen unter „Eigene Auswertung“.",
      points: [
        "Standard: oben den Zeitraum wählen (7, 30, 90 Tage oder 1 Jahr), Termine nach Meine, Teilnehmer und Öffentlich filtern.",
        "Eigene Auswertung: Was (Aufgaben, Termine, Kontakte, Dokumente), für wen (ich, alle oder eine Person), Zeitraum, Filter und Gruppierung wählen. Das Ergebnis erscheint sofort.",
        "Darstellung als Tabelle, Balken, Torte oder Linie (Linie bei Gruppierung nach Tag, Woche oder Monat).",
        "„Auswertung speichern“ legt die Einstellungen unter einem Namen oben ab. Das Ergebnis wird bei jedem Öffnen neu berechnet. Die Adresse lässt sich auch als Lesezeichen speichern. Gespeicherte Auswertungen kannst du auf der Übersicht anzeigen (dort „Anpassen“).",
        "„CSV“ lädt die Zahlen für Excel herunter, „Bild“ ein PNG in den Farben des Themes. Das geht auch bei jedem Standard-Diagramm.",
        "Gezählt wird nur, was du sehen darfst. Mit dem Recht „Alle verwalten“ (Admin) sind es die Einträge aller Nutzer.",
        "Admins sehen unter „Standard“ zusätzlich Anmeldungen, Aktivität und belegten Speicher.",
      ],
    },
    en: {
      title: "Statistics",
      intro: "Ready-made charts under “Standard”, your own combinations under “Custom report”.",
      points: [
        "Standard: choose the period at the top (7, 30, 90 days or 1 year), filter events by Mine, Participant and Public.",
        "Custom report: choose what (tasks, events, contacts, documents), for whom (me, everyone or one person), period, filters and grouping. The result appears right away.",
        "Show it as a table, bars, pie or line (line when grouping by day, week or month).",
        "“Save report” keeps the settings under a name at the top. The result is recalculated every time you open it. You can also bookmark the address. Saved reports can be shown on the dashboard (“Customize” there).",
        "“CSV” downloads the numbers for Excel, “Image” a PNG in the colours of your theme. This also works for every standard chart.",
        "Only what you are allowed to see is counted. With the “Manage all” permission (admin) it covers all users' entries.",
        "Under “Standard”, admins also see sign-ins, activity and storage used.",
      ],
    },
  },
  einstellungen: {
    de: {
      title: "Einstellungen",
      intro: "Alles, was du für dich persönlich einstellen kannst, sortiert nach Kategorien (am PC links, am Handy oben).",
      points: [
        "Konto: deine Kontaktdaten und je Feld, ob das Team es sieht oder es privat bleibt. Dazu E-Mail-Adresse und Passwort ändern, beides mit deinem aktuellen Passwort bestätigt.",
        "Darstellung: Farbschema Hell, Dunkel, Linovation oder wie im System, dazu die Sprache. Ohne eigene Wahl gilt Linovation.",
        "Übersicht: Ort fürs Wetter und Nachrichten-Themen.",
        "Benachrichtigungen: Push-Erinnerungen auf diesem Gerät einschalten.",
        "Kalender: Abo-Link für Outlook, Apple oder Google Kalender. Wie ein Passwort behandeln.",
        "Daten und API (mit API-Recht): API-Schlüssel, Export und Import als CSV (Excel) oder JSON und die API-Dokumentation.",
      ],
    },
    en: {
      title: "Settings",
      intro: "Everything you can set up for yourself, sorted into categories (on the left on a computer, at the top on a phone).",
      points: [
        "Account: your contact details and, per field, whether the team sees it or it stays private. Plus change your email address and password, both confirmed with your current password.",
        "Appearance: colour scheme Light, Dark, Linovation or as in the system, plus the language. Without a choice, Linovation is used.",
        "Dashboard: weather location and news topics.",
        "Notifications: turn on push reminders on this device.",
        "Calendar: subscription link for Outlook, Apple or Google Calendar. Treat it like a password.",
        "Data and API (with API rights): API keys, export and import as CSV (Excel) or JSON and the API documentation.",
      ],
    },
  },
  changelog: {
    de: {
      title: "Changelog",
      intro: "Was sich in jeder Version des Organizers geändert hat.",
      points: [
        "Die neueste Version steht oben.",
        "Ein Punkt im Menü zeigt, dass es seit deinem letzten Besuch etwas Neues gibt.",
        "Die aktuelle Versionsnummer steht unten in der Seitenleiste.",
      ],
    },
    en: {
      title: "Changelog",
      intro: "What changed in each version of the organizer.",
      points: [
        "The newest version is at the top.",
        "A dot in the menu shows there is something new since your last visit.",
        "The current version number is at the bottom of the sidebar.",
      ],
    },
  },
  suche: {
    de: {
      title: "Suche",
      intro: "Findet Termine, Aufgaben, Kontakte, Team und Dokumente.",
      points: [
        "Den Begriff oben ins Suchfeld eingeben. Standard ist der Bereich, in dem du gerade bist.",
        "Mit dem Schalter „Global“ wird überall gesucht, Treffer aus dem aktuellen Bereich stehen zuerst.",
        "Ein Klick auf einen Treffer öffnet ihn. Bei Kontakten gibt es E-Mail- und Anruf-Knöpfe.",
      ],
    },
    en: {
      title: "Search",
      intro: "Finds events, tasks, contacts, team and documents.",
      points: [
        "Type a term into the search field at the top. By default it searches the area you're in.",
        "The “Global” switch searches everywhere, with results from the current area first.",
        "Click a result to open it. Contacts have email and call buttons.",
      ],
    },
  },
  nutzer: {
    de: {
      title: "Nutzerverwaltung",
      intro: "Nur für Admins: Konten, Rollen und Rechte verwalten.",
      points: [
        "„Neuer Nutzer“ oben rechts legt ein Konto an. Der Benutzername entsteht aus Vor- und Nachname (z. B. maxmustermann, bei Doppelten mit Zahl) und ist änderbar. E-Mail ist freiwillig.",
        "Das Passwort wird automatisch als Einmal-Passwort erzeugt. Mit E-Mail geht es per Mail an die Person, sonst bekommst du einen Einmallink (7 Tage gültig) zum Weitergeben. Klappt die Mail nicht, siehst du das Passwort selbst. Beim ersten Login muss die Person ein eigenes Passwort festlegen.",
        "Suchfeld und Schnellfilter (Rolle, gesperrt, eigene Rechte, Passwort offen, inaktiv) finden Konten sofort. Sortieren nach Name, Neueste oder Zuletzt aktiv.",
        "Rolle wählen: Admin (darf alles), Nutzer (fast alles) oder Gast (nur öffentliche Termine, bis du mehr freigibst).",
        "„Profil und Rechte“ schaltet Einzelrechte je Person an und aus, auch für die API.",
        "Konten sperren, entsperren oder löschen. Löschen und „Konten bereinigen“ zeigen erst eine Vorschau aller Einträge und Spuren. Wer ohne E-Mail sein Passwort vergessen hat, bekommt hier einen neuen Einmallink (Ketten-Symbol) oder ein Einmal-Passwort.",
        "„Demodaten einfügen“ füllt dein Konto mit Beispielen zum Ausprobieren.",
        "Das Konto mit der Krone ist der Eigentümer. Andere Admins können es nicht löschen, sperren, herabstufen, ändern oder sein Passwort zurücksetzen, auch nicht über die API. Versuche stehen im Aktivitätsprotokoll. Nur der Eigentümer selbst übergibt die Rolle (unten auf dieser Seite, mit seinem Passwort). Der letzte aktive Admin lässt sich nie sperren, herabstufen oder löschen.",
      ],
    },
    en: {
      title: "User management",
      intro: "Admins only: manage accounts, roles and permissions.",
      points: [
        "“New user” at the top right creates an account. The username is built from first and last name (e.g. maxmustermann, with a number if taken) and can be changed. Email is optional.",
        "The password is generated automatically as a one-time password. With an email it is mailed to the person, otherwise you get a one-time link (valid 7 days) to pass on. If the mail fails, you see the password yourself. At first sign-in the person has to set their own password.",
        "The search box and quick filters (role, locked, custom permissions, password pending, inactive) find accounts instantly. Sort by name, newest or last active.",
        "Choose a role: Admin (may do everything), User (almost everything) or Guest (only public events until you grant more).",
        "“Profile and permissions” turns individual permissions on and off per person, also for the API.",
        "Lock, unlock or delete accounts. Deleting and “Clean up accounts” first show a preview of all entries and traces. Anyone without email who forgot their password gets a new one-time link (chain icon) or a one-time password here.",
        "“Insert demo data” fills your account with examples to try out.",
        "The account with the crown is the owner. Other admins cannot delete, lock, demote or change it or reset its password, not even through the API. Attempts appear in the activity log. Only the owner transfers the role (at the bottom of this page, with their password). The last active admin can never be locked, demoted or deleted.",
      ],
    },
  },
  nutzerBereinigen: {
    de: {
      title: "Konten bereinigen",
      intro: "Entfernt Konten samt ihren Einträgen und Spuren, z. B. Testkonten vor einer Vorstellung.",
      points: [
        "Konten wählen und „Vorschau anzeigen“: Es wird noch nichts gelöscht.",
        "Die Vorschau zeigt Termine, Kontakte, Aufgabenlisten, Aufgaben in fremden Listen, Dokumente, Einträge anderer, die die Konten bearbeitet haben, Protokoll-Vermerke und Einträge im Aktivitätsprotokoll.",
        "Angehakt = wird gelöscht. Nicht angehakte eigene Einträge gehen an dich über, wenn das Konto gelöscht wird. Einträge anderer bleiben standardmäßig.",
        "Vor dem Löschen die Sicherung (JSON mit allen Daten und Dateien) herunterladen und bestätigen.",
        "Mit dem Konto verschwinden Sitzungen, Freigaben, Zuweisungen, Ordner, API-Schlüssel, Push-Geräte, gespeicherte Filter und Auswertungen.",
      ],
    },
    en: {
      title: "Clean up accounts",
      intro: "Removes accounts with their entries and traces, e.g. test accounts before a presentation.",
      points: [
        "Choose accounts and click “Show preview”: nothing is deleted yet.",
        "The preview lists events, contacts, task lists, tasks in other people's lists, documents, other people's entries these accounts edited, minutes notes and activity log entries.",
        "Ticked = will be deleted. Unticked own entries are transferred to you when the account is deleted. Other people's entries stay by default.",
        "Before deleting, download the backup (JSON with all data and files) and confirm it.",
        "Deleting the account also removes its sessions, shares, assignments, folders, API keys, push devices, saved filters and reports.",
      ],
    },
  },
  nutzerDetail: {
    de: {
      title: "Profil und Rechte",
      intro: "Profil und Einzelrechte einer Person.",
      points: [
        "Profil: Kontaktdaten der Person bearbeiten.",
        "E-Mail-Adresse ändern: neue Anmelde-Adresse eintragen, bei Konten mit Benutzername auch leeren. Das eigene Konto ändert die Adresse in den Einstellungen, das Eigentümer-Konto kann nur es selbst ändern.",
        "Auch dein eigenes Konto hat hier eine Seite (Regler-Symbol in deiner Zeile). Rolle, Sperren und Löschen gibt es für dich selbst nicht, damit du dich nicht aussperrst.",
        "Rechte: je Bereich ein- oder ausschalten. Abweichungen von der Rolle werden als eigene Einstellung gespeichert.",
        "„Standard der Rolle“ setzt alles wieder auf die Rechte der Rolle zurück.",
        "API-Rechte gelten nur zusammen mit den Datenrechten darüber.",
      ],
    },
    en: {
      title: "Profile and permissions",
      intro: "A person's profile and individual permissions.",
      points: [
        "Profile: edit the person's contact details.",
        "Change email address: enter a new sign-in address; accounts with a username can also leave it empty. Your own account changes its address in the settings, and only the owner account can change its own.",
        "Your own account has a page here too (slider icon in your row). Role, locking and deleting are not available for yourself, so you cannot lock yourself out.",
        "Permissions: turn them on or off per area. Differences from the role are saved as a custom setting.",
        "“Role default” resets everything to the role's permissions.",
        "API permissions only apply together with the data permissions above.",
      ],
    },
  },
  aktivitaet: {
    de: {
      title: "Aktivitätsprotokoll",
      intro: "Nur für Admins: wer hat wann was geändert.",
      points: [
        "Filter nach Nutzer, Bereich und Aktion (z. B. nur „gelöscht“ oder „Anmeldung fehlgeschlagen“), Suche nach Titel oder Name. Ein Klick auf das Aktions-Schild filtert direkt danach.",
        "Mit „Neuere“ und „Ältere“ blätterst du.",
        "„Löschmodus“ blendet Haken und Löschknöpfe ein: Einträge markieren und „Markierte löschen“, oder nach Suche/Filter „Alle Treffer löschen“. Gespeichert wird dabei nur die Anzahl, keine Titel.",
        "Einträge werden nach einer festen Frist automatisch gelöscht.",
      ],
    },
    en: {
      title: "Activity log",
      intro: "Admins only: who changed what and when.",
      points: [
        "Filter by user, area and action (e.g. only “deleted” or “Sign-in failed”), search by title or name. Clicking an action badge filters by it directly.",
        "Use “Newer” and “Older” to page through.",
        "“Delete mode” shows checkboxes and delete buttons: tick entries and click “Delete selected”, or after searching/filtering “Delete all matches”. Only the number is logged, no titles.",
        "Entries are deleted automatically after a fixed period.",
      ],
    },
  },
  oeffentlich: {
    de: {
      title: "Öffentliche Termine",
      intro: "Alle als öffentlich markierten Termine, ohne Anmeldung und nur zum Lesen.",
      points: [
        "Ansicht und Monat wechselst du oben, „Heute“ springt zurück.",
        "Ein Klick auf einen Tag zeigt seine Termine.",
        "Mit „Anmelden“ oben rechts kommst du in deinen Organizer.",
      ],
    },
    en: {
      title: "Public events",
      intro: "All events marked public, without signing in and read-only.",
      points: [
        "Change view and month at the top, “Today” jumps back.",
        "Click a day to see its events.",
        "“Sign in” at the top right takes you to your organizer.",
      ],
    },
  },
};

/** Hinweise, die für jede Seite gelten (unten im Hilfe-Fenster). */
export const HELP_GENERAL = {
  de: "Oben findest du die Suche, den Sprachwechsel DE/EN und dein Menü (Theme, Einstellungen, Abmelden). Je nach deinen Rechten siehst du nicht alle Knöpfe.",
  en: "At the top you find search, the DE/EN language switch and your menu (theme, settings, sign out). Depending on your permissions, you may not see every button.",
};
