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
import { canSeeEvent, canSee } from "@/server/access";
import { can } from "@/lib/session";
import { ensureFolderPath } from "@/server/folders";
import { saveUpload } from "@/server/documents";
import { occurrencesBetween } from "@/lib/recurrence";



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

/**
 * „Protokoll anlegen“: legt ein vorausgefülltes Protokoll (Markdown) im Ordner
 * Protokolle/<Jahr> an, hängt es an den Termin und öffnet es zum Bearbeiten.
 * Gibt es für dieses Vorkommen schon eins, wird das vorhandene geöffnet.
 */
export async function createMinutesDocument(eventId: string, occurrence: string) {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const e = await db.event.findFirst({
    where: { AND: [{ id: eventId }, canSeeEvent(user), { needsMinutes: true }] },
    include: {
      owner: { select: { name: true } },
      room: { select: { name: true } },
      shares: { select: { userId: true, user: { select: { name: true } } } },
      contacts: { where: canSee(user, "kontakte"), select: { firstName: true, lastName: true, company: true } },
      minutes: true,
    },
  });
  // Nur Organisator, Eingeladene oder wer alle Termine bearbeiten darf
  if (!e || !(e.ownerId === user.id || e.shares.some((s) => s.userId === user.id) || can(user, "kalender.alle")))
    redirect(`/kalender/${eventId}`);
  const at = new Date(occurrence);
  const occ =
    occurrencesBetween(e, new Date(at.getTime() - 60_000), new Date(at.getTime() + 60_000)).find((o) => o.start.getTime() === at.getTime()) ??
    { start: e.start, end: e.end };
  const existing = e.minutes.find((m) => m.occurrence.getTime() === occ.start.getTime() && m.documentId);
  if (existing?.documentId && (await db.document.count({ where: { id: existing.documentId } })))
    redirect(`/dokumente/${existing.documentId}?bearbeiten&zurueck=${encodeURIComponent(`/kalender/${e.id}`)}`);

  const line = (label: string, value: string | null | undefined) => (value ? `**${label}:** ${value}  \n` : "");
  const participants = [
    ...e.shares.map((s) => s.user.name),
    ...e.contacts.map((c) => [`${c.firstName} ${c.lastName}`.trim(), c.company && `(${c.company})`].filter(Boolean).join(" ")),
  ];
  const when = e.allDay
    ? tr.fmt(occ.start, "EEEE, d. MMMM yyyy")
    : `${tr.fmt(occ.start, "EEEE, d. MMMM yyyy")}, ${tr.fmt(occ.start, "HH:mm")}–${tr.fmt(occ.end, "HH:mm")} ${tr("Uhr")}`;
  const text =
    `# ${tr("Protokoll")}: ${e.title}\n\n` +
    line(tr("Datum"), when) +
    line(tr("Ort"), [e.room?.name, e.location !== e.room?.name ? e.location : null].filter(Boolean).join(", ")) +
    line(tr("Online"), e.meetingUrl) +
    line(tr("Organisator"), e.owner.name) +
    line(tr("Teilnehmer"), participants.join(", ") || "–") +
    line(tr("Protokoll"), user.name) +
    `\n## ${tr("Tagesordnung")}\n\n1. \n2. \n\n` +
    `## ${tr("Besprochen")}\n\n- \n\n` +
    `## ${tr("Beschlüsse")}\n\n- \n\n` +
    `## ${tr("Aufgaben")}\n\n| ${tr("Was")} | ${tr("Wer")} | ${tr("Bis wann")} |\n|---|---|---|\n|  |  |  |\n\n` +
    `## ${tr("Nächster Termin")}\n\n`;
  const safeTitle = e.title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 120);
  const name = `${tr("Protokoll")} ${safeTitle} ${tr.fmt(occ.start, "yyyy-MM-dd")}.md`;
  const folderId = await ensureFolderPath(user.id, `${tr("Protokolle")}/${tr.fmt(occ.start, "yyyy")}`);
  const doc = await saveUpload(user, new File([text], name, { type: "text/markdown" }), {
    folderId,
    tags: [tr("protokoll").toLowerCase()],
    mimeType: "text/markdown",
  });
  await db.document.update({ where: { id: doc.id }, data: { description: tr("Protokoll zum Termin „{title}“ am {date}", { title: e.title, date: tr.fmt(occ.start, "d.M.yyyy") }) } });
  await db.event.update({ where: { id: e.id }, data: { documents: { connect: { id: doc.id } } } });
  await grantAttachmentAccess(user, [doc.id], await eventParticipants(e.id));
  await db.eventMinutes.upsert({
    where: { eventId_occurrence: { eventId: e.id, occurrence: occ.start } },
    create: { eventId: e.id, occurrence: occ.start, doneBy: user.name, documentId: doc.id },
    update: { documentId: doc.id },
  });
  revalidatePath("/kalender");
  revalidatePath("/dokumente");
  redirect(`/dokumente/${doc.id}?bearbeiten&zurueck=${encodeURIComponent(`/kalender/${e.id}`)}`);
}
