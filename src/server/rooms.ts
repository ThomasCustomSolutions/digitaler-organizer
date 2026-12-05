import { getT } from "@/server/i18n";
import "server-only";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { expandEvents, occurrencesBetween, overlapsRange } from "@/lib/recurrence";

export type RoomBooking = { eventId: string; start: Date; end: Date; title: string; mine: boolean };

/**
 * Belegungen aller Räume im Zeitraum. Termine, die der Nutzer nicht sehen darf,
 * erscheinen nur als „Belegt“ ohne Titel.
 */
export async function roomBookings(user: Actor | null, from: Date, to: Date, excludeEventId?: string) {
  const tr = await getT();
  const where = { AND: [{ roomId: { not: null } }, overlapsRange(from, to), ...(excludeEventId ? [{ id: { not: excludeEventId } }] : [])] };
  const [events, visible] = await Promise.all([
    db.event.findMany({
      where,
      select: { id: true, title: true, start: true, end: true, allDay: true, recurrence: true, recurrenceUntil: true, roomId: true, ownerId: true },
    }),
    user ? db.event.findMany({ where: { AND: [where, canSeeEvent(user)] }, select: { id: true } }) : [],
  ]);
  const canSee = new Set(visible.map((v) => v.id));
  const map = new Map<string, RoomBooking[]>();
  for (const o of expandEvents(events, from, to)) {
    if (o.start >= to || o.end <= from) continue;
    const list = map.get(o.roomId!) ?? [];
    list.push({
      eventId: o.id,
      start: o.start,
      end: o.end,
      title: canSee.has(o.id) ? o.title : tr("Belegt"),
      mine: o.ownerId === user?.id,
    });
    map.set(o.roomId!, list);
  }
  return map;
}

/**
 * Erste Überschneidung, wenn der Termin (bzw. eines seiner Vorkommen im ersten Jahr)
 * im gewählten Raum mit einer anderen Buchung kollidiert. null = frei.
 */
export async function roomConflict(
  roomId: string,
  ev: { start: Date; end: Date; recurrence: string | null; recurrenceUntil: Date | null },
  excludeEventId?: string,
) {
  const horizon = new Date(ev.start.getTime() + 366 * 86_400_000);
  const mine = occurrencesBetween(ev, ev.start, horizon).slice(0, 400);
  if (mine.length === 0) return null;
  const from = mine[0].start;
  const to = mine[mine.length - 1].end;
  const others = await db.event.findMany({
    where: { AND: [{ roomId }, overlapsRange(from, to), ...(excludeEventId ? [{ id: { not: excludeEventId } }] : [])] },
    select: { id: true, start: true, end: true, recurrence: true, recurrenceUntil: true, allDay: true },
  });
  const theirs = expandEvents(others, from, to);
  for (const m of mine) {
    const hit = theirs.find((t) => t.start < m.end && t.end > m.start);
    if (hit) return m.start;
  }
  return null;
}

/** Raum prüfen: muss existieren und zur Zeit frei sein. Liefert eine Fehlermeldung oder null. */
export async function checkRoom(
  d: { roomId: string | null; start: Date; end: Date; recurrence: string | null; recurrenceUntil: Date | null },
  eventId?: string,
) {
  const tr = await getT();
  if (!d.roomId) return null;
  const room = await db.room.findUnique({ where: { id: d.roomId }, select: { name: true } });
  if (!room) return tr("Der gewählte Raum existiert nicht mehr.");
  const clash = await roomConflict(d.roomId, d, eventId);
  return clash
    ? tr("{name} ist am {v1} schon belegt. Bitte einen freien Raum wählen.", { name: room.name, v1: tr.fmt(clash, "d. MMMM yyyy 'um' HH:mm") })
    : null;
}
