import "server-only";
import { db } from "@/lib/db";

/**
 * Schutz vor doppelten Einträgen. Verglichen wird ohne Groß-/Kleinschreibung und
 * ohne doppelte Leerzeichen („Einkauf  erledigen“ = „einkauf erledigen“).
 *
 * Bewusst als Prüfung in der App statt als Datenbank-Regel: Bestehende Doppel aus
 * der Zeit davor bleiben so erhalten (keine Migration, die an Altdaten scheitert),
 * nur neue kommen nicht mehr dazu.
 */
export const sameKey = (s: string | null | undefined) =>
  (s ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("de");

/** Aufgabe mit gleichem Titel in derselben Liste (ohne die Aufgabe selbst beim Bearbeiten). */
export async function findTodoDuplicate(listId: string, title: string, exceptId?: string) {
  const key = sameKey(title);
  const rows = await db.todo.findMany({
    where: { listId, ...(exceptId && { id: { not: exceptId } }) },
    select: { id: true, title: true, status: true },
  });
  return rows.find((t) => sameKey(t.title) === key) ?? null;
}

/**
 * Eigene Liste mit gleichem Namen. Listen, die andere mit mir geteilt haben,
 * zählen nicht (die sind am Symbol und am Namen des Besitzers erkennbar).
 */
export async function findListDuplicate(ownerId: string, name: string, exceptId?: string) {
  const key = sameKey(name);
  const rows = await db.todoList.findMany({
    where: { ownerId, ...(exceptId && { id: { not: exceptId } }) },
    select: { id: true, name: true },
  });
  return rows.find((l) => sameKey(l.name) === key) ?? null;
}

/** Freier Name für eine wiederhergestellte Liste: „Name“, sonst „Name (2)“, „Name (3)“ … */
export async function freeListName(ownerId: string, name: string) {
  const taken = new Set(
    (await db.todoList.findMany({ where: { ownerId }, select: { name: true } })).map((l) => sameKey(l.name)),
  );
  if (!taken.has(sameKey(name))) return name;
  for (let i = 2; ; i++) {
    const candidate = `${name.slice(0, 74)} (${i})`;
    if (!taken.has(sameKey(candidate))) return candidate;
  }
}

type ContactLike = {
  firstName: string;
  lastName?: string | null;
  company?: string | null;
  email?: string | null;
};

/**
 * Doppelter Kontakt im eigenen Adressbuch. Regel:
 * - gleiche E-Mail-Adresse → derselbe Mensch, egal wie der Name geschrieben ist;
 * - sonst gleicher Vor- und Nachname bei gleicher Firma (beide ohne Firma zählt als gleich).
 * So bleiben zwei verschiedene „Thomas Müller“ bei verschiedenen Firmen möglich.
 */
export async function findContactDuplicate(ownerId: string, c: ContactLike, exceptId?: string) {
  const rows = await db.contact.findMany({
    where: { ownerId, ...(exceptId && { id: { not: exceptId } }) },
    select: { id: true, firstName: true, lastName: true, company: true, email: true },
  });
  const email = sameKey(c.email);
  if (email) {
    const byMail = rows.find((r) => sameKey(r.email) === email);
    if (byMail) return { contact: byMail, reason: "email" as const };
  }
  const name = `${sameKey(c.firstName)}|${sameKey(c.lastName)}|${sameKey(c.company)}`;
  const byName = rows.find((r) => `${sameKey(r.firstName)}|${sameKey(r.lastName)}|${sameKey(r.company)}` === name);
  return byName ? { contact: byName, reason: "name" as const } : null;
}

export const contactLabel = (c: ContactLike) => `${c.firstName} ${c.lastName ?? ""}`.trim();

/** Raum mit gleichem Namen (Räume gelten für alle). */
export async function findRoomDuplicate(name: string, exceptId?: string) {
  const key = sameKey(name);
  const rows = await db.room.findMany({
    where: exceptId ? { id: { not: exceptId } } : {},
    select: { id: true, name: true },
  });
  return rows.find((r) => sameKey(r.name) === key) ?? null;
}

/**
 * Ordnernamen vereinheitlichen: Gibt es beim Besitzer schon „Steuern“, landet
 * „steuern“ im selben Ordner statt in einem zweiten, fast gleichen.
 */
export async function existingFolderName(ownerId: string, folder: string) {
  if (!folder) return folder;
  const key = sameKey(folder);
  const rows = await db.document.findMany({
    where: { ownerId, folder: { equals: folder, mode: "insensitive" } },
    select: { folder: true },
    orderBy: { createdAt: "asc" },
    take: 1,
  });
  return rows.find((r) => sameKey(r.folder) === key)?.folder ?? folder;
}
