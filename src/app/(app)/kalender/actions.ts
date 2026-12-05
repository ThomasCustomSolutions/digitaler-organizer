"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission, requireUser } from "@/lib/session";
import { canDelete, canEdit } from "@/server/access";
import { linksFromForm } from "@/server/event-links";
import { defaultSeriesEnd, isRecurrence, nextReminderAt } from "@/lib/recurrence";
import type { FormState } from "@/app/(auth)/actions";
import { eventParticipants, grantAttachmentAccess } from "@/server/documents";
import { logActivity } from "@/server/activity";
import { isCategory } from "@/lib/categories";
import { roomBookings, roomConflict } from "@/server/rooms";

/** Raum prüfen: muss existieren und zur Zeit frei sein. Liefert eine Fehlermeldung oder null. */
async function checkRoom(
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

const eventSchema = z
  .object({
    title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(200),
    description: z.string().trim().max(5000).optional(),
    location: z.string().trim().max(200).optional(),
    allDay: z
      .string()
      .optional()
      .transform((v) => v === "on"),
    startDate: z.string().min(1, "Bitte ein Startdatum angeben."),
    startTime: z.string().optional(),
    endDate: z.string().min(1, "Bitte ein Enddatum angeben."),
    endTime: z.string().optional(),
    reminder: z.string().optional(),
    category: z.string().optional(),
    meetingUrl: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .refine((v) => !v || /^https:\/\//i.test(v), "Der Meeting-Link muss mit https:// beginnen."),
    needsMinutes: z
      .string()
      .optional()
      .transform((v) => v === "on"),
    roomId: z.string().optional(),
    visibility: z.enum(["privat", "oeffentlich"]).default("privat"),
    recurrence: z.string().optional(),
    recurrenceUntil: z.string().optional(),
  })
  .transform((d) => {
    // Datum und Uhrzeit werden in der Server-Zeitzone (TZ, Standard Europe/Berlin) interpretiert
    const start = new Date(`${d.startDate}T${d.allDay ? "00:00" : d.startTime || "00:00"}`);
    const end = new Date(`${d.endDate}T${d.allDay ? "23:59" : d.endTime || "00:00"}`);
    const reminderMinutes = d.reminder ? Math.round(Number(d.reminder)) : null;
    const recurrence = isRecurrence(d.recurrence) ? d.recurrence : null;
    // Serie endet am Ende des gewählten Tages; ohne Angabe nach einem Jahr (außer jährlich)
    const recurrenceUntil = !recurrence
      ? null
      : d.recurrenceUntil
        ? new Date(`${d.recurrenceUntil}T23:59:59`)
        : defaultSeriesEnd(start, recurrence);
    const series = { start, end, recurrence, recurrenceUntil, allDay: d.allDay, reminderMinutes };
    return {
      title: d.title,
      description: d.description || null,
      location: d.location || null,
      allDay: d.allDay,
      category: isCategory(d.category) ? d.category : null,
      meetingUrl: d.meetingUrl || null,
      needsMinutes: d.needsMinutes,
      roomId: d.roomId || null,
      isPublic: d.visibility === "oeffentlich",
      start,
      end,
      reminderMinutes,
      recurrence,
      recurrenceUntil,
      // Bei Serien die nächste anstehende Erinnerung, sonst die des Termins
      reminderAt: recurrence ? nextReminderAt(series, new Date()) : nextReminderAt(series, new Date(0)),
    };
  })
  .refine(
    (d) => d.reminderMinutes === null || (Number.isFinite(d.reminderMinutes) && d.reminderMinutes >= 0 && d.reminderMinutes <= 60 * 24 * 60),
    "Die Erinnerung muss zwischen 0 Minuten und 60 Tagen vor dem Termin liegen.",
  )
  .refine((d) => !isNaN(d.start.getTime()) && !isNaN(d.end.getTime()), "Ungültiges Datum.")
  .refine((d) => d.end >= d.start, "Das Ende darf nicht vor dem Beginn liegen.")
  .refine(
    (d) => !d.recurrenceUntil || d.recurrenceUntil >= d.start,
    "Die Serie darf nicht vor dem ersten Termin enden.",
  );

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
  redirect(`/kalender?tag=${tr.fmt(parsed.data.start, "yyyy-MM-dd")}`);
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
