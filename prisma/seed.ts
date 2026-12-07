/**
 * Demodaten für die Vorstellung.  Aufruf:  npm run db:seed
 * Legt zwei Konten an (falls noch nicht vorhanden):
 *   admin@demo.de / demo1234  (Administrator)
 *   anna@demo.de  / demo1234  (Nutzerin)
 *   gast@demo.de  / demo1234  (Gast, sieht nur öffentliche Termine)
 */
import "dotenv/config";
import { addDays, setHours, setMinutes, startOfDay } from "date-fns";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { computeReminderAt } from "@/lib/reminders";

const at = (dayOffset: number, h: number, m = 0) => setMinutes(setHours(addDays(startOfDay(new Date()), dayOffset), h), m);

type Profile = { company?: string; position?: string; phone?: string; mobile?: string; city?: string; postalCode?: string; street?: string; birthday?: Date };

async function ensureUser(firstName: string, lastName: string, email: string, role: "admin" | "user" | "guest", profile: Profile = {}) {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return existing;
  await auth.api.createUser({ body: { name: `${firstName} ${lastName}`, email, password: "demo1234", role } });
  return db.user.update({ where: { email }, data: { firstName, lastName, ...profile } });
}

async function main() {
  const admin = await ensureUser("Thomas", "Demo", "admin@demo.de", "admin", {
    company: "Demo GmbH", position: "Projektleitung", phone: "030 1234560", mobile: "0171 1234567",
    street: "Hauptstraße 1", postalCode: "10115", city: "Berlin", birthday: new Date("1990-03-14"),
  });
  const anna = await ensureUser("Anna", "Beispiel", "anna@demo.de", "user", {
    company: "Demo GmbH", position: "Vertrieb", phone: "030 1234561", city: "Potsdam", birthday: new Date("1993-07-02"),
  });
  await ensureUser("Gerd", "Gast", "gast@demo.de", "guest");

  if (await db.event.count({ where: { ownerId: admin.id } })) {
    console.log("Demodaten sind schon vorhanden.");
    return;
  }

  // Termine
  const events = [
    { title: "Team-Meeting", start: at(0, 10), end: at(0, 11), location: "Büro, Raum 2", reminderMinutes: 15 },
    { title: "Zahnarzt", start: at(1, 8, 30), end: at(1, 9, 15), location: "Praxis Dr. Weiß", reminderMinutes: 60 },
    { title: "Elternabend", start: at(3, 19), end: at(3, 20, 30), location: "Grundschule", reminderMinutes: 1440, isPublic: true },
    { title: "Sommerfest im Verein", start: at(8, 15), end: at(8, 22), location: "Vereinsheim", reminderMinutes: 1440, isPublic: true },
    { title: "Urlaub", start: at(10, 0), end: setHours(at(14, 0), 23), allDay: true, reminderMinutes: 2880 },
    { title: "Projektabgabe", start: at(6, 0), end: setHours(at(6, 0), 23), allDay: true, reminderMinutes: 1440 },
  ];
  for (const e of events) {
    await db.event.create({
      data: {
        ...e,
        allDay: e.allDay ?? false,
        ownerId: admin.id,
        reminderAt: computeReminderAt(e.start, e.allDay ?? false, e.reminderMinutes),
      },
    });
  }
  const shared = await db.event.create({
    data: { title: "Familienessen", start: at(2, 18), end: at(2, 21), location: "Zuhause", ownerId: admin.id },
  });
  await db.eventShare.create({ data: { eventId: shared.id, userId: anna.id, canEdit: true } });

  // Aufgaben
  const personal = await db.todoList.create({ data: { name: "Persönlich", ownerId: admin.id } });
  const shopping = await db.todoList.create({ data: { name: "Einkauf", ownerId: admin.id } });
  await db.todoListShare.create({ data: { listId: shopping.id, userId: anna.id, canEdit: true } });
  await db.todo.createMany({
    data: [
      { title: "Steuererklärung abgeben", listId: personal.id, createdById: admin.id, priority: "HOCH", dueDate: addDays(new Date(), -1) },
      { title: "Auto zum TÜV bringen", listId: personal.id, createdById: admin.id, status: "IN_ARBEIT", dueDate: addDays(new Date(), 5) },
      { title: "Geburtstagsgeschenk für Max", listId: personal.id, createdById: admin.id, dueDate: addDays(new Date(), 2) },
      { title: "Fitnessstudio kündigen", listId: personal.id, createdById: admin.id, status: "ERLEDIGT", completedAt: new Date() },
      { title: "Milch", listId: shopping.id, createdById: admin.id },
      { title: "Kaffee", listId: shopping.id, createdById: admin.id, status: "ERLEDIGT", completedAt: new Date() },
    ],
  });

  await db.todo.create({ data: { title: "Brot", listId: shopping.id, createdById: anna.id, assignees: { create: { userId: anna.id } } } });

  // Kontakte
  await db.contact.createMany({
    data: [
      { firstName: "Max", lastName: "Mustermann", company: "Musterfirma GmbH", email: "max@example.com", mobile: "+49 170 1234567", city: "Kiel", ownerId: admin.id },
      { firstName: "Erika", lastName: "Gabler", email: "erika@example.com", phone: "0431 987654", street: "Holstenstraße 1", postalCode: "24103", city: "Kiel", birthday: new Date("1985-03-12"), ownerId: admin.id },
      { firstName: "Praxis", lastName: "Dr. Weiß", company: "Zahnarztpraxis", phone: "0431 555123", city: "Kiel", ownerId: admin.id },
      { firstName: "Hausverwaltung", lastName: "Nord", email: "info@example.org", phone: "040 1234567", city: "Hamburg", ownerId: admin.id },
    ],
  });
  // Favoriten sind persönlich (Tabelle ContactFavorite)
  const favs = await db.contact.findMany({ where: { ownerId: admin.id, firstName: { in: ["Max", "Praxis"] } }, select: { id: true } });
  await db.contactFavorite.createMany({ data: favs.map((c) => ({ contactId: c.id, userId: admin.id })) });

  // Dokumente (kleine Textdateien in der Datenbank-Ablage)
  const docs = [
    { name: "Mietvertrag-Notizen.txt", folder: "Wohnung", tags: ["vertrag"], text: "Kündigungsfrist: 3 Monate" },
    { name: "Rechnung-Handwerker.txt", folder: "Finanzen/2026", tags: ["rechnung"], text: "Rechnung Nr. 4711 über 240 €" },
    { name: "Packliste-Urlaub.txt", folder: "Privat", tags: ["urlaub", "liste"], text: "Pass, Ladekabel, Sonnencreme" },
  ];
  for (const d of docs) {
    const data = Buffer.from(d.text, "utf8");
    await db.document.create({
      data: {
        name: d.name,
        folderId: await (async () => {
          let parentId: string | null = null;
          for (const name of d.folder.split("/")) {
            const f: { id: string } =
              (await db.folder.findFirst({ where: { ownerId: admin.id, parentId, name } })) ??
              (await db.folder.create({ data: { name, parentId, ownerId: admin.id } }));
            parentId = f.id;
          }
          return parentId;
        })(),
        tags: d.tags,
        mimeType: "text/plain",
        size: data.byteLength,
        storageKey: `seed/${d.name}`,
        ownerId: admin.id,
        file: { create: { data: new Uint8Array(data) } },
      },
    });
  }
  console.log("Demodaten angelegt. Anmeldung: admin@demo.de / demo1234");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
