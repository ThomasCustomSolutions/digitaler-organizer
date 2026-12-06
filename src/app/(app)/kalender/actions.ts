"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eventSchema } from "@/server/validation";
import { db } from "@/lib/db";
import { requirePermission, requireUser } from "@/lib/session";
import { canDelete, canEdit } from "@/server/access";
import { linksFromForm } from "@/server/event-links";
import type { FormState } from "@/app/(auth)/actions";
import { eventParticipants, grantAttachmentAccess } from "@/server/documents";
import { logActivity } from "@/server/activity";
import { checkRoom, roomBookings } from "@/server/rooms";



/** Rücksprung nach dem Speichern: nur interne Pfade (z. B. "/" für die Übersicht). */
function backTarget(formData: FormData | string | undefined, fallback: string) {
  const b = typeof formData === "string" || formData === undefined ? formData : formData.get("zurueck");
  return typeof b === "string" && b.startsWith("/") && !b.startsWith("//") ? b : fallback;
}

export async function createEvent(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("kalender.anlegen");
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const roomError = await checkRoom(parsed.data);
  if (roomError) return { error: roomError };
  const links = await linksFromForm(user, formData);
  const ev = await db.event.create({
    data: {
      ...parsed.data,
      ownerId: user.id,
      contacts: { connect: links.contacts },
      documents: { connect: links.documents },
    },
  });
  await grantAttachmentAccess(user, links.documents.map((d) => d.id), await eventParticipants(ev.id));
  await logActivity({ actor: user, action: "angelegt", area: "kalender", title: ev.title, targetId: ev.id });
  revalidatePath("/kalender");
  redirect(backTarget(formData, `/kalender?tag=${tr.fmt(parsed.data.start, "yyyy-MM-dd")}`));
}

export async function updateEvent(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("kalender.anlegen");
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };

  const existing = await db.event.findFirst({ where: { id, ...canEdit(user, "kalender") } });
  if (!existing) return { error: tr("Keine Berechtigung.") };
  const roomError = await checkRoom(parsed.data, id);
  if (roomError) return { error: roomError };

  // Erinnerung erneut auslösen, wenn sich der Zeitpunkt geändert hat
  const reminderChanged = existing.reminderAt?.getTime() !== parsed.data.reminderAt?.getTime();
  const links = await linksFromForm(user, formData, id);
  await db.event.update({
    where: { id },
    data: {
      ...parsed.data,
      ...(reminderChanged && { reminderSentAt: null }),
      contacts: { set: links.contacts },
      documents: { set: links.documents },
    },
  });
  await grantAttachmentAccess(user, links.documents.map((d) => d.id), await eventParticipants(id));
  await logActivity({ actor: user, action: "geaendert", area: "kalender", title: parsed.data.title, targetId: id });
  revalidatePath("/kalender");
  redirect(backTarget(formData, `/kalender?tag=${tr.fmt(parsed.data.start, "yyyy-MM-dd")}`));
}

export async function deleteEvent(id: string, back?: string) {
  const user = await requirePermission("kalender.anlegen");
  const ev = await db.event.findFirst({ where: { id, ...canDelete(user, "kalender") }, select: { title: true } });
  if (ev) {
    await db.event.delete({ where: { id } });
    await logActivity({ actor: user, action: "geloescht", area: "kalender", title: ev.title, targetId: id });
  }
  revalidatePath("/kalender");
  redirect(backTarget(back, "/kalender"));
}

/** Termin für mich aus- oder wieder einblenden (z. B. zugespammte öffentliche Termine). */
export async function setEventHidden(id: string, hidden: boolean, back?: string) {
  const user = await requireUser();
  const me = await db.user.findUnique({ where: { id: user.id }, select: { hiddenEvents: true } });
  const list = new Set(me?.hiddenEvents ?? []);
  if (hidden) list.add(id);
  else list.delete(id);
  await db.user.update({ where: { id: user.id }, data: { hiddenEvents: [...list].slice(-1000) } });
  revalidatePath("/kalender");
  revalidatePath("/");
  if (back) redirect(backTarget(back, "/kalender"));
}

/** Protokoll für ein Vorkommen eines Meetings als erledigt/offen markieren. */
export async function setMinutesDone(eventId: string, occurrence: string, done: boolean) {
  const user = await requirePermission("kalender.anlegen");
  const ev = await db.event.findFirst({ where: { AND: [{ id: eventId }, canEdit(user, "kalender")] }, select: { id: true } });
  const at = new Date(occurrence);
  if (!ev || isNaN(at.getTime())) return;
  if (done)
    await db.eventMinutes.upsert({
      where: { eventId_occurrence: { eventId, occurrence: at } },
      create: { eventId, occurrence: at, doneBy: user.name },
      update: {},
    });
  else await db.eventMinutes.deleteMany({ where: { eventId, occurrence: at } });
  revalidatePath("/kalender/protokolle");
}

/** Freie und belegte Räume für einen Zeitraum (für den Termin-Dialog). */
export async function roomAvailability(startIso: string, endIso: string, excludeEventId?: string) {
  const user = await requireUser();
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return [];
  const [rooms, bookings] = await Promise.all([
    db.room.findMany({ orderBy: { name: "asc" } }),
    roomBookings(user, start, end, excludeEventId),
  ]);
  return rooms.map((r) => ({
    id: r.id,
    name: r.name,
    capacity: r.capacity,
    busy: (bookings.get(r.id) ?? []).map((b) => ({ title: b.title, start: b.start.toISOString(), end: b.end.toISOString() })),
  }));
}
