import "server-only";
import { randomUUID } from "node:crypto";
import { addDays, addHours, nextMonday, setHours, setMinutes, startOfDay } from "date-fns";
import { db } from "@/lib/db";
import { nextReminderAt } from "@/lib/recurrence";
import { storage } from "@/server/storage";
import { ensureFolderPath } from "@/server/folders";
import { findContactDuplicate, findListDuplicate, findTodoDuplicate } from "@/server/duplicates";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Füllt die App für die Vorstellung mit Beispielen: Termine, Aufgaben,
 * Kontakte und Dokumente für das angegebene Konto. Andere aktive Nutzer
 * werden bei einigen Einträgen beteiligt (Freigaben, Zuständigkeiten).
 */
export const DEMO_MARKER = "Jour fixe";

const day = (offset: number, h = 0, m = 0) => setMinutes(setHours(addDays(startOfDay(new Date()), offset), h), m);

/** Reines Datum (Spalte @db.Date) wie aus einem Datumsfeld: Mitternacht UTC. */
const dateOnly = (offset: number) => {
  const d = addDays(new Date(), offset);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};

const futureOnly = (d: Date | null) => (d && d > new Date() ? d : null);

/** Minimales, gültiges PDF mit einigen Textzeilen. */
function makePdf(title: string, lines: string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const text = [
    "BT /F1 20 Tf 60 780 Td",
    `(${esc(title)}) Tj`,
    "/F1 11 Tf 0 -36 Td",
    ...lines.map((l) => `(${esc(l)}) Tj 0 -18 Td`),
    "ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(text, "latin1")} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

export async function fillDemoData(ownerId: string): Promise<{ created: boolean }> {
  const base = await fillBase(ownerId);
  const history = await fillHistory(ownerId);
  return { created: base || history };
}

export const HISTORY_LIST = "Erledigtes (Beispiel)";

/** Kleiner, fester Zufallsgenerator, damit die Beispiele bei jedem Einfügen gleich aussehen. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/**
 * Verlauf für die Auswertungen: erledigte Aufgaben und vergangene Termine
 * der letzten zwölf Wochen, mit echten Zeitstempeln in der Vergangenheit.
 */
async function fillHistory(ownerId: string): Promise<boolean> {
  if (await db.todoList.findFirst({ where: { ownerId, name: HISTORY_LIST } })) return false;
  const rnd = seeded(42);
  const titles = [
    "Angebot prüfen",
    "Rechnung bezahlen",
    "Kundentermin vorbereiten",
    "Protokoll verschicken",
    "Backup kontrollieren",
    "Unterlagen scannen",
    "Reisekosten abrechnen",
    "Newsletter schreiben",
    "Vertrag verlängern",
    "Druckerpatronen bestellen",
    "Meeting-Notizen ablegen",
    "Präsentation überarbeiten",
    "Lieferanten anrufen",
    "Urlaubsantrag stellen",
    "Budget abstimmen",
  ];
  const list = await db.todoList.create({ data: { name: HISTORY_LIST, color: "green", ownerId } });
  const prios = ["NIEDRIG", "MITTEL", "MITTEL", "HOCH"] as const;
  const todos = [];
  for (let i = 0; i < 60; i++) {
    // Mehr Aufgaben in den letzten Wochen, damit der Verlauf ansteigt
    const ageDays = Math.floor(84 * Math.pow(rnd(), 1.3)) + 1;
    const created = setHours(addDays(startOfDay(new Date()), -ageDays), 8 + Math.floor(rnd() * 9));
    const dueIn = 2 + Math.floor(rnd() * 10);
    const doneAfter = Math.floor(rnd() * 14);
    const done = ageDays - doneAfter > 0 && rnd() < 0.85;
    const completedAt = done ? setHours(addDays(created, doneAfter), 9 + Math.floor(rnd() * 8)) : null;
    const due = addDays(created, dueIn);
    todos.push({
      title: `${titles[i % titles.length]}${i >= titles.length ? ` (${Math.floor(i / titles.length) + 1})` : ""}`,
      priority: prios[Math.floor(rnd() * prios.length)],
      status: done ? ("ERLEDIGT" as const) : rnd() < 0.5 ? ("IN_ARBEIT" as const) : ("OFFEN" as const),
      dueDate: new Date(Date.UTC(due.getFullYear(), due.getMonth(), due.getDate())),
      completedAt,
      createdAt: created,
      listId: list.id,
      createdById: ownerId,
    });
  }
  await db.todo.createMany({ data: todos });

  const eventTitles = [
    "Kundengespräch",
    "Team-Meeting",
    "Telefonkonferenz",
    "Workshop",
    "Mittagessen mit Kunde",
    "Arzttermin",
  ];
  const events = [];
  for (let i = 0; i < 45; i++) {
    const ageDays = 1 + Math.floor(rnd() * 84);
    let d = addDays(startOfDay(new Date()), -ageDays);
    // Wochenende seltener
    if ((d.getDay() === 0 || d.getDay() === 6) && rnd() < 0.7) d = addDays(d, d.getDay() === 0 ? 1 : -1);
    const start = setHours(d, 8 + Math.floor(rnd() * 9));
    events.push({ title: eventTitles[i % eventTitles.length], start, end: addHours(start, 1), ownerId });
  }
  await db.event.createMany({ data: events });
  return true;
}

async function fillBase(ownerId: string): Promise<boolean> {
  if (await db.event.findFirst({ where: { ownerId, title: { startsWith: DEMO_MARKER } } })) return false;

  const others = await db.user.findMany({
    where: { id: { not: ownerId }, banned: false },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 4,
  });
  const otherIds = others.map((o) => o.id);
  const shareAll = (canEdit: boolean) => otherIds.map((userId) => ({ userId, canEdit }));

  // ---------------- Termine ----------------
  const monday = nextMonday(startOfDay(new Date()));
  type E = {
    title: string;
    start: Date;
    end: Date;
    location?: string;
    description?: string;
    allDay?: boolean;
    isPublic?: boolean;
    reminderMinutes?: number | null;
    share?: boolean;
    recurrence?: string;
    category?: string;
    room?: string;
    needsMinutes?: boolean;
    meetingUrl?: string;
  };
  // Räume für die Raumverwaltung (bleiben bestehen, falls schon angelegt)
  const roomIds: Record<string, string> = {};
  for (const r of [
    { name: "Besprechungsraum 1", capacity: 8, description: "1. OG, Bildschirm" },
    { name: "Schulungsraum", capacity: 20, description: "EG, Beamer" },
    { name: "Konferenzraum", capacity: 12, description: "2. OG, Videokonferenz" },
  ]) {
    roomIds[r.name] = (await db.room.upsert({ where: { name: r.name }, create: r, update: {} })).id;
  }
  const events: E[] = [
    {
      title: `${DEMO_MARKER} Team`,
      start: setHours(addDays(monday, -7), 9),
      end: setMinutes(setHours(addDays(monday, -7), 9), 45),
      location: "Besprechungsraum 1",
      description: "Wöchentlicher Abgleich: Stand der Projekte, Termine, Urlaube.",
      reminderMinutes: 15,
      share: true,
      recurrence: "woechentlich",
      category: "praesenz",
      room: "Besprechungsraum 1",
      needsMinutes: true,
    },
    {
      title: "Online-Abstimmung IT",
      start: day(2, 11),
      end: day(2, 11, 30),
      description: "Kurzer Austausch per Teams.",
      reminderMinutes: 10,
      share: true,
      category: "online",
      meetingUrl: "https://teams.microsoft.com/",
      needsMinutes: true,
    },
    {
      title: "Quartalsbericht",
      start: day(4, 9),
      end: day(4, 10),
      description: "Zahlen des Quartals vorstellen.",
      reminderMinutes: 4320,
      recurrence: "quartalsweise",
      category: "praesenz",
      room: "Konferenzraum",
      needsMinutes: true,
    },
    {
      title: "Kundentermin Stadtwerke",
      start: day(1, 14),
      end: day(1, 15, 30),
      location: "Stadtwerke, Haus B",
      description: "Vorstellung des Organizers, Fragen zur Rechteverwaltung klären.",
      reminderMinutes: 60,
      share: true,
      category: "kunde",
    },
    { title: "Zahnarzt", start: day(2, 8, 30), end: day(2, 9, 15), location: "Praxis Dr. Weiß", reminderMinutes: 1440, category: "privat" },
    {
      title: "Workshop: Prozesse digitalisieren",
      start: day(3, 13),
      end: day(3, 17),
      location: "Schulungsraum",
      description: "Mit allen Abteilungen. Laptop mitbringen.",
      reminderMinutes: 1440,
      share: true,
      category: "praesenz",
      room: "Schulungsraum",
    },
    {
      title: "Betriebsversammlung",
      start: day(5, 10),
      end: day(5, 12),
      location: "Kantine",
      description: "Offen für alle Mitarbeitenden und Gäste.",
      isPublic: true,
      reminderMinutes: 1440,
    },
    {
      title: "Projektabgabe Organizer",
      start: day(6),
      end: day(6, 23, 59),
      allDay: true,
      reminderMinutes: 2880,
      share: true,
    },
    {
      title: "Tag der offenen Tür",
      start: day(9, 10),
      end: day(9, 16),
      location: "Hauptgebäude",
      description: "Führungen jede volle Stunde.",
      isPublic: true,
      reminderMinutes: 1440,
    },
    {
      title: "Weihnachtsfeier",
      start: day(14, 18),
      end: day(14, 23),
      location: "Restaurant Seeblick",
      description: "Anmeldung bis Monatsmitte.",
      isPublic: true,
      reminderMinutes: 2880,
    },
    { title: "Urlaub", start: day(18), end: day(24, 23, 59), allDay: true, reminderMinutes: null, category: "urlaub" },
    {
      title: "Messe Digital Days",
      start: day(30, 9),
      end: day(31, 17),
      location: "Messehalle 3, Hamburg",
      reminderMinutes: 2880,
      share: true,
    },
  ];
  for (const e of events) {
    const allDay = e.allDay ?? false;
    const reminderMinutes = e.reminderMinutes ?? null;
    await db.event.create({
      data: {
        title: e.title,
        start: e.start,
        end: e.end,
        allDay,
        location: e.location ?? null,
        description: e.description ?? null,
        isPublic: e.isPublic ?? false,
        reminderMinutes,
        recurrence: e.recurrence ?? null,
        category: e.category ?? null,
        roomId: e.room ? roomIds[e.room] : null,
        needsMinutes: e.needsMinutes ?? false,
        meetingUrl: e.meetingUrl ?? null,
        // Nur künftige Erinnerungen planen, vergangene nicht nachträglich verschicken
        reminderAt: futureOnly(
          nextReminderAt(
            { ...e, allDay, reminderMinutes, recurrence: e.recurrence ?? null, recurrenceUntil: null },
            new Date(),
          ),
        ),
        ownerId,
        shares: e.share ? { create: shareAll(true) } : undefined,
      },
    });
  }

  // ---------------- Aufgaben ----------------
  const [first, second] = otherIds;
  const lists = [
    {
      name: "Projekt Organizer",
      color: "blue",
      share: true,
      todos: [
        { title: "Präsentation für die Vorstellung vorbereiten", priority: "HOCH", status: "IN_ARBEIT", due: 4 },
        { title: "Beschreibung (2 Seiten) schreiben", priority: "HOCH", due: 5 },
        { title: "Demodaten prüfen", priority: "MITTEL", status: "ERLEDIGT" },
        { title: "Push-Erinnerung am Handy testen", priority: "MITTEL", due: 1, assignees: [first] },
        { title: "Rechte für Gäste durchspielen", priority: "NIEDRIG", due: 3, assignees: [second] },
        { title: "Feedback vom Kundentermin einarbeiten", priority: "MITTEL", due: 8 },
      ],
    },
    {
      name: "Büro",
      color: "green",
      share: true,
      todos: [
        { title: "Druckerpapier bestellen", priority: "NIEDRIG", due: -2 },
        { title: "Raum für Workshop buchen", priority: "MITTEL", status: "ERLEDIGT" },
        { title: "Getränke für die Betriebsversammlung", priority: "MITTEL", due: 4, assignees: [first, second] },
        { title: "Urlaubsplan fürs neue Jahr abstimmen", priority: "NIEDRIG", due: 12 },
      ],
    },
    {
      name: "Persönlich",
      color: "orange",
      share: false,
      todos: [
        { title: "Steuererklärung abgeben", priority: "HOCH", due: -1 },
        { title: "Geschenke besorgen", priority: "MITTEL", status: "IN_ARBEIT", due: 10 },
        { title: "Auto zum TÜV", priority: "MITTEL", due: 7 },
        { title: "Fitnessstudio kündigen", priority: "NIEDRIG", status: "ERLEDIGT" },
      ],
    },
  ] as const;
  // Anlagedatum über die letzten zwei Wochen verteilen, damit die Auswertungen realistisch aussehen
  let n = 0;
  for (const l of lists) {
    // Gibt es die Liste schon (z. B. eigene „Persönlich“), kommen die Beispiele dort hinein, ohne doppelte Titel
    const list =
      (await findListDuplicate(ownerId, l.name)) ??
      (await db.todoList.create({
        data: { name: l.name, color: l.color, ownerId, shares: l.share ? { create: shareAll(true) } : undefined },
      }));
    for (const t of l.todos) {
      if (await findTodoDuplicate(list.id, t.title)) continue;
      const status = "status" in t ? t.status : "OFFEN";
      await db.todo.create({
        data: {
          title: t.title,
          priority: t.priority,
          status,
          dueDate: "due" in t ? dateOnly(t.due) : null,
          completedAt: status === "ERLEDIGT" ? new Date() : null,
          createdAt: addHours(new Date(), -((n++ * 31) % 336) - 1),
          assignees:
            "assignees" in t && l.share
              ? { create: t.assignees.filter((id): id is string => !!id).map((userId) => ({ userId })) }
              : undefined,
          listId: list.id,
          createdById: ownerId,
        },
      });
    }
  }

  // ---------------- Kontakte ----------------
  // favorite: wird als persönlicher Favorit des Nutzers angelegt, der die Demodaten einfügt
  const demoContacts: (Prisma.ContactCreateManyInput & { favorite?: boolean })[] = [
      {
        firstName: "Max",
        lastName: "Mustermann",
        company: "Musterfirma GmbH",
        email: "max@example.com",
        mobile: "+49 170 1234567",
        city: "Kiel",
        favorite: true,
        notes: "Ansprechpartner für das Pilotprojekt.",
        ownerId,
      },
      {
        firstName: "Erika",
        lastName: "Gabler",
        company: "Stadtwerke",
        email: "erika.gabler@example.com",
        phone: "0431 987654",
        street: "Holstenstraße 1",
        postalCode: "24103",
        city: "Kiel",
        birthday: new Date("1985-03-12T00:00:00Z"),
        ownerId,
      },
      {
        firstName: "Jonas",
        lastName: "Petersen",
        company: "IT-Service Nord",
        email: "support@example.net",
        phone: "040 555 0101",
        city: "Hamburg",
        notes: "Hotline Mo bis Fr 8 bis 18 Uhr.",
        ownerId,
      },
      {
        firstName: "Praxis",
        lastName: "Dr. Weiß",
        company: "Zahnarztpraxis",
        phone: "0431 555123",
        city: "Kiel",
        favorite: true,
        ownerId,
      },
      {
        firstName: "Lena",
        lastName: "Hoffmann",
        company: "Druckerei Hoffmann",
        email: "lena@example.org",
        mobile: "+49 151 2223344",
        city: "Rendsburg",
        ownerId,
      },
      {
        firstName: "Hausverwaltung",
        lastName: "Nord",
        email: "info@example.org",
        phone: "040 1234567",
        city: "Hamburg",
        ownerId,
      },
      {
        firstName: "Sophie",
        lastName: "Krüger",
        company: "Restaurant Seeblick",
        phone: "0431 777888",
        city: "Kiel",
        notes: "Weihnachtsfeier: Tisch für 25 Personen reserviert.",
        ownerId,
      },
      {
        firstName: "Oma",
        lastName: "Hilde",
        mobile: "+49 160 9876543",
        birthday: new Date("1948-12-20T00:00:00Z"),
        favorite: true,
        ownerId,
      },
  ];
  // Nur Kontakte, die es im Adressbuch noch nicht gibt
  const freshContacts = [];
  for (const c of demoContacts) if (!(await findContactDuplicate(ownerId, c))) freshContacts.push(c);
  for (const { favorite, ...c } of freshContacts)
    await db.contact.create({ data: { ...c, ...(favorite && { favoritedBy: { create: { userId: ownerId } } }) } });

  // ---------------- Dokumente ----------------
  const docs: {
    name: string;
    folder: string;
    tags: string[];
    mimeType: string;
    data: Buffer;
    description?: string;
    share?: boolean;
    template?: boolean;
  }[] = [
    {
      name: "Projektplan Organizer.pdf",
      folder: "Projekte/Organizer",
      tags: ["projekt", "plan"],
      mimeType: "application/pdf",
      description: "Meilensteine bis zur Abgabe",
      share: true,
      data: makePdf("Projektplan Organizer", [
        "1. Anforderungen aufnehmen  - erledigt",
        "2. Technik festlegen (Next.js, PostgreSQL)  - erledigt",
        "3. Pflichtfunktionen umsetzen  - erledigt",
        "4. Eigene Ideen umsetzen  - laeuft",
        "5. Beschreibung und Praesentation  - offen",
      ]),
    },
    {
      name: "Protokoll Jour fixe.md",
      folder: "Besprechungen/Protokolle",
      tags: ["protokoll", "team"],
      mimeType: "text/markdown",
      share: true,
      data: Buffer.from(
        "# Protokoll Jour fixe\n\n- Stand Organizer: Pflichtfunktionen fertig, Rechteverwaltung live\n- Kundentermin Stadtwerke vorbereiten\n- Weihnachtsfeier: Anmeldung bis Monatsmitte\n\nNächster Termin: Montag, 9 Uhr\n",
      ),
    },
    {
      name: "Rechnung 2026-117.pdf",
      folder: "Finanzen/2026/Rechnungen",
      tags: ["rechnung"],
      mimeType: "application/pdf",
      data: makePdf("Rechnung 2026-117", [
        "IT-Service Nord",
        "Wartung Netzwerk, November",
        "Betrag: 240,00 EUR",
        "Zahlbar bis 15.12.",
      ]),
    },
    {
      name: "Reisekosten November.csv",
      folder: "Finanzen/2026/Reisekosten",
      tags: ["reisekosten", "tabelle"],
      mimeType: "text/csv",
      data: Buffer.from(
        "Datum;Ziel;Km;Betrag\n03.11.;Hamburg;96;28,80\n12.11.;Rendsburg;38;11,40\n21.11.;Lübeck;82;24,60\n",
      ),
    },
    {
      name: "Mietvertrag Büro.pdf",
      folder: "Verträge",
      tags: ["vertrag", "büro"],
      mimeType: "application/pdf",
      description: "Kündigungsfrist 6 Monate zum Quartalsende",
      data: makePdf("Mietvertrag Buero", [
        "Mieter: Musterfirma GmbH",
        "Flaeche: 180 qm",
        "Kuendigungsfrist: 6 Monate zum Quartalsende",
      ]),
    },
    {
      name: "Vorlage Besprechung.txt",
      folder: "",
      tags: ["vorlage", "besprechung"],
      mimeType: "text/plain",
      template: true,
      description: "Zentrale Vorlage für Besprechungsnotizen",
      data: Buffer.from("Besprechung am:\nTeilnehmende:\n\n1. Stand\n2. Offene Punkte\n3. Nächste Schritte\n"),
    },
    {
      name: "Packliste Messe.txt",
      folder: "Messe",
      tags: ["messe", "liste"],
      mimeType: "text/plain",
      data: Buffer.from("Roll-up, Flyer (200 Stück), Laptop, Ladekabel, Visitenkarten, Namensschilder\n"),
    },
  ];
  for (const d of docs) {
    const storageKey = `${ownerId}/${randomUUID()}`;
    const doc = await db.document.create({
      data: {
        name: d.name,
        description: d.description ?? null,
        folderId: d.template ? null : await ensureFolderPath(ownerId, d.folder),
        tags: d.tags,
        mimeType: d.mimeType,
        size: d.data.byteLength,
        storageKey,
        ownerId,
        isTemplate: d.template ?? false,
        shares: d.share ? { create: shareAll(false) } : undefined,
      },
    });
    await storage.put(storageKey, doc.id, d.data, d.mimeType);
  }

  return true;
}
