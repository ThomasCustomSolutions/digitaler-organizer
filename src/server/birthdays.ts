import "server-only";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canSee } from "@/server/access";
import type { CalendarEvent } from "@/components/month-calendar";

/** contactId: Kontakt oder (bei Team-Mitgliedern) Nutzer-ID; href führt zur passenden Seite */
export type Birthday = { contactId: string; name: string; date: Date; age: number | null; href: string };

/** Geburtstag im Jahr `year` (lokales Datum). Am 29. Februar wird in Nicht-Schaltjahren der 28. gefeiert. */
function inYear(birthday: Date, year: number) {
  const m = birthday.getUTCMonth();
  let d = birthday.getUTCDate();
  if (m === 1 && d === 29 && new Date(year, 1, 29).getMonth() !== 1) d = 28;
  return new Date(year, m, d);
}

/**
 * Geburtstage der sichtbaren Kontakte und der Kollegen im Zeitraum [from, to].
 * Kollegen nur, wenn sie den Geburtstag nicht als privat markiert haben (der eigene immer).
 */
export async function birthdaysBetween(user: Actor, from: Date, to: Date): Promise<Birthday[]> {
  if (!can(user, "kontakte.sehen")) return [];
  const [contacts, team] = await Promise.all([
    db.contact.findMany({
      where: { AND: [canSee(user, "kontakte"), { birthday: { not: null } }] },
      select: { id: true, firstName: true, lastName: true, birthday: true },
    }),
    db.user.findMany({
      where: {
        banned: false,
        birthday: { not: null },
        OR: [{ id: user.id }, { NOT: { privateFields: { has: "birthday" } } }],
      },
      select: { id: true, firstName: true, lastName: true, name: true, birthday: true },
    }),
  ]);
  const people = [
    ...contacts.map((c) => ({ ...c, href: `/kontakte/${c.id}` })),
    ...team.map((u) => ({ ...u, firstName: u.firstName || u.name, href: `/kontakte/team/${u.id}` })),
  ];
  const out: Birthday[] = [];
  for (const c of people) {
    for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
      const date = inYear(c.birthday!, y);
      if (date < new Date(from.getFullYear(), from.getMonth(), from.getDate()) || date > to) continue;
      const birthYear = c.birthday!.getUTCFullYear();
      // Jahr 1900 oder früher gilt als „Jahr unbekannt“
      out.push({
        contactId: c.id,
        name: `${c.firstName} ${c.lastName}`.trim(),
        href: c.href,
        date,
        age: birthYear > 1900 && birthYear <= y ? y - birthYear : null,
      });
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Geburtstage als ganztägige Einträge für die Monatsansicht. */
export function birthdayEvents(list: Birthday[]): CalendarEvent[] {
  return list.map((b) => ({
    id: b.contactId,
    key: `geb-${b.contactId}-${b.date.getFullYear()}`,
    title: `${b.name}${b.age !== null ? ` (${b.age})` : ""}`,
    description: null,
    location: null,
    start: b.date,
    end: new Date(b.date.getFullYear(), b.date.getMonth(), b.date.getDate(), 23, 59),
    allDay: true,
    isPublic: false,
    recurrence: null,
    reminderMinutes: null,
    ownerId: "",
    owner: { name: "" },
    href: b.href,
    birthday: true,
  }));
}
