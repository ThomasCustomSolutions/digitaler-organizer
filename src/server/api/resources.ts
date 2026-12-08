import "server-only";
import { format } from "date-fns";
import { db } from "@/lib/db";
import type { ApiArea } from "@/lib/permissions";
import { RECURRENCES, isRecurrence, overlapsRange } from "@/lib/recurrence";
import { CATEGORIES } from "@/lib/categories";
import { checkFiles } from "@/lib/file-types";
import { canDelete, canEdit, canSee, canSeeDocument, canSeeEvent, permissionOf } from "@/server/access";
import { logActivity } from "@/server/activity";
import { linksFromForm } from "@/server/event-links";
import { deleteWhere, editWhere, eventParticipants, grantAttachmentAccess, saveUpload, versionKeys } from "@/server/documents";
import { ensureFolderPath, folderPaths, siblingNamed, splitPath } from "@/server/folders";
import { checkRoom, roomBookings } from "@/server/rooms";
import { storage } from "@/server/storage";
import { moveListToTrash } from "@/server/todo-trash";
import { contactSchema, eventSchema, parseTags, priorityEnum, roomSchema, statusEnum, todoSchema } from "@/server/validation";
import { ApiError, requirePerm, type ApiCtx } from "./core";
import {
  contactLabel,
  findContactDuplicate,
  findListDuplicate,
  findRoomDuplicate,
  findTodoDuplicate,
  sameKey,
} from "@/server/duplicates";

/** 409, wenn es den Eintrag schon gibt (siehe src/server/duplicates.ts). */
const duplicate = (message: string, field: string) => new ApiError(409, "duplicate", message, field);

async function checkContact(ctx: ApiCtx, ownerId: string, c: Parameters<typeof findContactDuplicate>[1], exceptId?: string) {
  const dup = await findContactDuplicate(ownerId, c, exceptId);
  if (!dup) return;
  const name = contactLabel(dup.contact);
  throw dup.reason === "email"
    ? duplicate(ctx.tr("Die E-Mail-Adresse gehört schon zum Kontakt „{name}“.", { name }), "email")
    : duplicate(ctx.tr("Den Kontakt „{name}“ gibt es schon{company}. Ergänze lieber den vorhandenen Eintrag.", { name, company: dup.contact.company ? ` (${dup.contact.company})` : "" }), "lastName");
}

async function checkTodo(ctx: ApiCtx, listId: string, title: string, exceptId?: string) {
  const dup = await findTodoDuplicate(listId, title, exceptId);
  if (dup) throw duplicate(ctx.tr("In dieser Liste gibt es schon die Aufgabe „{title}“.", { title: dup.title }), "title");
}

async function checkList(ctx: ApiCtx, ownerId: string, name: string, exceptId?: string) {
  const dup = await findListDuplicate(ownerId, name, exceptId);
  if (dup) throw duplicate(ctx.tr("Du hast schon eine Liste „{name}“.", { name: dup.name }), "name");
}
import { getTeamMember, searchTeam, type TeamMember } from "@/server/team";
import { assigneeIdsFromInput, assigneeInclude, assigneeNames, resolveAssignees, setAssignees } from "@/server/todo-assignees";
import { z } from "zod";
import { setContactFavorite } from "@/server/favorites";

/**
 * Die Bereiche der REST-API. Jeder Bereich beschreibt seine Felder einmal; daraus
 * entstehen die OpenAPI-Doku, die CSV-Spalten und die Umwandlung beim Import.
 * Prüfungen und Rechte kommen aus denselben Modulen wie in der App.
 */

export type Field = {
  name: string;
  type: "string" | "integer" | "boolean" | "array";
  format?: "date" | "date-time" | "uri" | "email";
  enum?: readonly string[];
  description: string;
  required?: boolean;
  readOnly?: boolean;
  /** Nur beim Schreiben (z. B. veraltete Felder), nicht in Antworten und Exporten */
  writeOnly?: boolean;
};
export type Filter = { name: string; description: string; enum?: readonly string[]; format?: "date" | "date-time" };
type Row = Record<string, unknown>;
type Input = Record<string, unknown>;

export type Resource = {
  key: string;
  area: ApiArea;
  title: string;
  description: string;
  fields: Field[];
  filters: Filter[];
  /** Anlegen/Ändern/Löschen möglich (Räume: nur Admins) */
  writable: boolean;
  /** Anlegen per Upload statt JSON (Dokumente) */
  upload?: boolean;
  /** Nur lesen und exportieren (Team: Profile pflegt jeder in der App selbst) */
  readOnly?: boolean;
  list(ctx: ApiCtx, q: URLSearchParams, page: { skip: number; take: number } | null): Promise<{ items: Row[]; total: number }>;
  get(ctx: ApiCtx, id: string): Promise<Row | null>;
  create(ctx: ApiCtx, input: Input): Promise<Row>;
  update(ctx: ApiCtx, id: string, input: Input): Promise<Row>;
  remove(ctx: ApiCtx, id: string): Promise<void>;
};

// --- Hilfen -----------------------------------------------------------------------------------

const TRUE = new Set(["true", "1", "ja", "yes", "x", "on", "wahr"]);

/** JSON- bzw. CSV-Werte in die Feldtypen umwandeln. Leere Zellen = null. Unbekannte und schreibgeschützte Felder fallen weg. */
export function coerce(fields: Field[], raw: Input): Input {
  const out: Input = {};
  for (const f of fields) {
    if (!(f.name in raw) || (f.readOnly && f.name !== "id")) continue;
    let v = raw[f.name];
    if (typeof v === "string") v = v.trim();
    if (v === "" || v === undefined) v = null;
    if (v !== null) {
      if (f.type === "boolean") v = typeof v === "boolean" ? v : TRUE.has(String(v).toLowerCase());
      else if (f.type === "integer") v = Number(v);
      else if (f.type === "array") v = Array.isArray(v) ? v.map(String) : String(v).split(/[,|]/).map((s) => s.trim()).filter(Boolean);
      else if (typeof v !== "string") v = String(v);
    }
    out[f.name] = v;
  }
  return out;
}

/** Wert für die Formular-Prüfregeln (Strings wie aus einem HTML-Formular). */
const str = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "on" : "") : String(v));
/** Wie ein abgeschicktes Formular: jedes Feld vorhanden, fehlende als leerer Text. */
const formOf = (o: Input, fields: Field[] = []) => ({
  ...Object.fromEntries(fields.filter((f) => !f.readOnly).map((f) => [f.name, ""])),
  ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, str(v)])),
});
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

function parseDate(ctx: ApiCtx, v: unknown, field: string): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = new Date(String(v));
  if (isNaN(d.getTime())) throw new ApiError(422, "validation", ctx.tr("Ungültiges Datum."), field);
  return d;
}

function zodFail(ctx: ApiCtx, err: z.ZodError): never {
  const i = err.issues[0];
  throw new ApiError(422, "validation", ctx.tr(i.message), i.path.join(".") || undefined);
}

const notFound = (ctx: ApiCtx): never => {
  throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
};

const search = (q: URLSearchParams) => q.get("q")?.trim().slice(0, 100) || null;
const contains = (v: string) => ({ contains: v, mode: "insensitive" as const });

const shareSelect = { select: { userId: true, canEdit: true } } as const;
const ownerSelect = { select: { name: true } } as const;
const ACCESS: Field = { name: "access", type: "string", enum: ["owner", "edit", "read"], readOnly: true, description: "Dein Zugriff: owner = Besitzer, edit = bearbeiten, read = nur lesen" };
const ID: Field = { name: "id", type: "string", readOnly: true, description: "Eindeutige ID. Beim Import: vorhandener Eintrag wird aktualisiert, sonst neu angelegt." };
const OWNER: Field = { name: "ownerName", type: "string", readOnly: true, description: "Besitzer" };
const TIMES: Field[] = [
  { name: "createdAt", type: "string", format: "date-time", readOnly: true, description: "Angelegt am" },
  { name: "updatedAt", type: "string", format: "date-time", readOnly: true, description: "Zuletzt geändert" },
];
const Q: Filter = { name: "q", description: "Suchbegriff" };

// --- Kontakte ---------------------------------------------------------------------------------

const contactInclude = { shares: shareSelect, owner: ownerSelect, favoritedBy: { select: { userId: true } } } as const;
type ContactRec = Awaited<ReturnType<typeof db.contact.findFirstOrThrow<{ include: typeof contactInclude }>>>;

const contactJson = (ctx: ApiCtx, c: ContactRec): Row => ({
  id: c.id,
  firstName: c.firstName,
  lastName: c.lastName,
  company: c.company,
  position: c.position,
  email: c.email,
  phone: c.phone,
  mobile: c.mobile,
  street: c.street,
  postalCode: c.postalCode,
  city: c.city,
  birthday: day(c.birthday),
  notes: c.notes,
  // Favoriten sind persönlich: Favorit des Schlüssel-Besitzers
  favorite: c.favoritedBy.some((f) => f.userId === ctx.actor.id),
  ownerName: c.owner.name,
  access: permissionOf(c, ctx.actor, "kontakte"),
  createdAt: iso(c.createdAt),
  updatedAt: iso(c.updatedAt),
});

const contacts: Resource = {
  key: "kontakte",
  area: "kontakte",
  title: "Kontakte",
  description: "Eigene und für dich freigegebene Kontakte.",
  writable: true,
  fields: [
    ID,
    { name: "firstName", type: "string", required: true, description: "Vorname oder Name" },
    { name: "lastName", type: "string", description: "Nachname" },
    { name: "company", type: "string", description: "Firma" },
    { name: "position", type: "string", description: "Funktion oder Abteilung" },
    { name: "email", type: "string", format: "email", description: "E-Mail" },
    { name: "phone", type: "string", description: "Telefon" },
    { name: "mobile", type: "string", description: "Mobil" },
    { name: "street", type: "string", description: "Straße" },
    { name: "postalCode", type: "string", description: "PLZ" },
    { name: "city", type: "string", description: "Ort" },
    { name: "birthday", type: "string", format: "date", description: "Geburtstag (JJJJ-MM-TT)" },
    { name: "notes", type: "string", description: "Notizen" },
    { name: "favorite", type: "boolean", description: "Mein Favorit (persönlich, pro Nutzer)" },
    OWNER,
    ACCESS,
    ...TIMES,
  ],
  filters: [Q, { name: "favorite", description: "Nur Favoriten (true)" }],
  async list(ctx, q, page) {
    const s = search(q);
    const where = {
      AND: [
        canSee(ctx.actor, "kontakte"),
        s ? { OR: ["firstName", "lastName", "company", "position", "email", "city", "postalCode"].map((f) => ({ [f]: contains(s) })) } : {},
        q.get("favorite") === "true" ? { favoritedBy: { some: { userId: ctx.actor.id } } } : {},
      ],
    };
    const [items, total] = await Promise.all([
      db.contact.findMany({ where, include: contactInclude, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], ...page }),
      db.contact.count({ where }),
    ]);
    return { items: items.map((c) => contactJson(ctx, c)), total };
  },
  async get(ctx, id) {
    const c = await db.contact.findFirst({ where: { AND: [{ id }, canSee(ctx.actor, "kontakte")] }, include: contactInclude });
    return c ? contactJson(ctx, c) : null;
  },
  async create(ctx, input) {
    requirePerm(ctx, "kontakte.anlegen");
    const parsed = contactSchema.safeParse(formOf(input, contacts.fields));
    if (!parsed.success) zodFail(ctx, parsed.error);
    const { favorite, ...data } = parsed.data;
    await checkContact(ctx, ctx.actor.id, data);
    const c = await db.contact.create({
      data: { ...data, ownerId: ctx.actor.id, ...(favorite && { favoritedBy: { create: { userId: ctx.actor.id } } }) },
      include: contactInclude,
    });
    await logActivity({ actor: ctx.actor, action: "angelegt", area: "kontakte", title: `${c.firstName} ${c.lastName}`.trim(), targetId: c.id });
    return contactJson(ctx, c);
  },
  async update(ctx, id, input) {
    requirePerm(ctx, "kontakte.anlegen");
    const current = await contacts.get(ctx, id);
    if (!current) notFound(ctx);
    const parsed = contactSchema.safeParse(formOf({ ...current, ...input }, contacts.fields));
    if (!parsed.success) zodFail(ctx, parsed.error);
    const owner = await db.contact.findFirst({ where: { id, ...canEdit(ctx.actor, "kontakte") }, select: { ownerId: true } });
    if (!owner) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
    const { favorite, ...data } = parsed.data;
    await checkContact(ctx, owner.ownerId, data, id);
    const res = await db.contact.updateMany({ where: { id, ...canEdit(ctx.actor, "kontakte") }, data });
    if (res.count === 0) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
    await setContactFavorite(ctx.actor.id, id, favorite);
    await logActivity({ actor: ctx.actor, action: "geaendert", area: "kontakte", title: `${parsed.data.firstName} ${parsed.data.lastName}`.trim(), targetId: id });
    return (await contacts.get(ctx, id))!;
  },
  async remove(ctx, id) {
    requirePerm(ctx, "kontakte.anlegen");
    const c = await db.contact.findFirst({ where: { id, ...canDelete(ctx.actor, "kontakte") } });
    if (!c) notFound(ctx);
    await db.contact.delete({ where: { id } });
    await logActivity({ actor: ctx.actor, action: "geloescht", area: "kontakte", title: `${c!.firstName} ${c!.lastName}`.trim(), targetId: id });
  },
};

// --- Termine ----------------------------------------------------------------------------------

const eventInclude = (ctx: ApiCtx) =>
  ({
    shares: shareSelect,
    owner: ownerSelect,
    room: { select: { name: true } },
    contacts: { where: canSee(ctx.actor, "kontakte"), select: { id: true } },
    documents: { where: canSeeDocument(ctx.actor), select: { id: true } },
  }) as const;

type EventRec = Awaited<ReturnType<typeof db.event.findFirstOrThrow<{ include: ReturnType<typeof eventInclude> }>>>;

const eventJson = (ctx: ApiCtx, e: EventRec): Row => ({
  id: e.id,
  title: e.title,
  description: e.description,
  location: e.location,
  start: iso(e.start),
  end: iso(e.end),
  allDay: e.allDay,
  isPublic: e.isPublic,
  recurrence: e.recurrence,
  recurrenceUntil: day(e.recurrenceUntil),
  reminderMinutes: e.reminderMinutes,
  category: e.category,
  meetingUrl: e.meetingUrl,
  needsMinutes: e.needsMinutes,
  roomId: e.roomId,
  roomName: e.room?.name ?? null,
  contactIds: e.contacts.map((c) => c.id),
  documentIds: e.documents.map((d) => d.id),
  ownerName: e.owner.name,
  role: e.ownerId === ctx.actor.id ? "organizer" : e.shares.some((s) => s.userId === ctx.actor.id) ? "participant" : null,
  access: e.isPublic && e.ownerId !== ctx.actor.id && !e.shares.some((s) => s.userId === ctx.actor.id) && !ctx.actor.perms.has("kalender.alle")
    ? "read"
    : permissionOf(e, ctx.actor, "kalender"),
  createdAt: iso(e.createdAt),
  updatedAt: iso(e.updatedAt),
});

/** JSON-Termin in die Formularfelder der App übersetzen (Uhrzeit in der Zeitzone des Servers). */
function eventForm(ctx: ApiCtx, d: Input) {
  const start = parseDate(ctx, d.start, "start");
  let end = parseDate(ctx, d.end, "end");
  if (start && !end) end = d.allDay ? start : new Date(start.getTime() + 3_600_000);
  if (d.recurrence && !isRecurrence(d.recurrence)) throw new ApiError(422, "validation", ctx.tr("Unbekannte Wiederholung."), "recurrence");
  const until = parseDate(ctx, d.recurrenceUntil, "recurrenceUntil");
  const fd = new FormData();
  for (const id of (d.contactIds as string[] | null) ?? []) fd.append("contactIds", id);
  for (const id of (d.documentIds as string[] | null) ?? []) fd.append("documentIds", id);
  return {
    form: formOf({
      title: d.title,
      description: d.description,
      location: d.location,
      allDay: !!d.allDay,
      startDate: start ? format(start, "yyyy-MM-dd") : "",
      startTime: start ? format(start, "HH:mm") : "",
      endDate: end ? format(end, "yyyy-MM-dd") : "",
      endTime: end ? format(end, "HH:mm") : "",
      reminder: d.reminderMinutes,
      category: d.category,
      meetingUrl: d.meetingUrl,
      needsMinutes: !!d.needsMinutes,
      roomId: d.roomId,
      visibility: d.isPublic ? "oeffentlich" : "privat",
      recurrence: d.recurrence,
      recurrenceUntil: until ? format(until, "yyyy-MM-dd") : "",
    }),
    links: fd,
  };
}

const events: Resource = {
  key: "termine",
  area: "kalender",
  title: "Termine",
  description: "Eigene, freigegebene und öffentliche Termine. Serien werden als ein Eintrag geliefert (erstes Vorkommen plus Wiederholung).",
  writable: true,
  fields: [
    ID,
    { name: "title", type: "string", required: true, description: "Titel" },
    { name: "description", type: "string", description: "Beschreibung" },
    { name: "location", type: "string", description: "Ort" },
    { name: "start", type: "string", format: "date-time", required: true, description: "Beginn (ISO 8601, z. B. 2026-12-10T09:00:00+01:00)" },
    { name: "end", type: "string", format: "date-time", description: "Ende (Standard: 1 Stunde nach Beginn)" },
    { name: "allDay", type: "boolean", description: "Ganztägig" },
    { name: "isPublic", type: "boolean", description: "Öffentlich (für alle sichtbar, auch ohne Anmeldung)" },
    { name: "recurrence", type: "string", enum: RECURRENCES.map((r) => r.value).filter(Boolean), description: "Wiederholung" },
    { name: "recurrenceUntil", type: "string", format: "date", description: "Letzter Tag der Serie (Standard: nach einem Jahr)" },
    { name: "reminderMinutes", type: "integer", description: "Erinnerung in Minuten vor Beginn" },
    { name: "category", type: "string", enum: CATEGORIES.map((c) => c.value), description: "Kategorie (online, kunde, praesenz, urlaub, privat). Frühere Werte vor_ort/intern werden zu praesenz, frei zu urlaub" },
    { name: "meetingUrl", type: "string", format: "uri", description: "Link zum Online-Meeting (https://…)" },
    { name: "needsMinutes", type: "boolean", description: "Protokoll nötig" },
    { name: "roomId", type: "string", description: "Raum (ID aus /raeume). Doppelbuchungen werden abgelehnt." },
    { name: "roomName", type: "string", readOnly: true, description: "Name des Raums" },
    { name: "contactIds", type: "array", description: "Verknüpfte Kontakte (IDs)" },
    { name: "documentIds", type: "array", description: "Verknüpfte Dokumente (IDs)" },
    { name: "role", type: "string", readOnly: true, enum: ["organizer", "participant"], description: "Deine Rolle: organizer = du hast den Termin angelegt, participant = du bist eingeladen (null = nur öffentlich sichtbar)" },
    OWNER,
    ACCESS,
    ...TIMES,
  ],
  filters: [
    Q,
    { name: "from", description: "Nur Termine ab diesem Zeitpunkt (inkl. Serien, die dann laufen)", format: "date-time" },
    { name: "to", description: "Nur Termine bis zu diesem Zeitpunkt", format: "date-time" },
  ],
  async list(ctx, q, page) {
    const s = search(q);
    const from = parseDate(ctx, q.get("from"), "from");
    const to = parseDate(ctx, q.get("to"), "to");
    const where = {
      AND: [
        canSeeEvent(ctx.actor),
        s ? { OR: [{ title: contains(s) }, { location: contains(s) }, { description: contains(s) }] } : {},
        from || to ? overlapsRange(from ?? new Date(0), to ?? new Date(8.64e15)) : {},
      ],
    };
    const [items, total] = await Promise.all([
      db.event.findMany({ where, include: eventInclude(ctx), orderBy: { start: "asc" }, ...page }),
      db.event.count({ where }),
    ]);
    return { items: items.map((e) => eventJson(ctx, e)), total };
  },
  async get(ctx, id) {
    const e = await db.event.findFirst({ where: { AND: [{ id }, canSeeEvent(ctx.actor)] }, include: eventInclude(ctx) });
    return e ? eventJson(ctx, e) : null;
  },
  async create(ctx, input) {
    requirePerm(ctx, "kalender.anlegen");
    const { form, links: fd } = eventForm(ctx, input);
    const parsed = eventSchema.safeParse(form);
    if (!parsed.success) zodFail(ctx, parsed.error);
    const roomError = await checkRoom(parsed.data);
    if (roomError) throw new ApiError(409, "room_conflict", roomError, "roomId");
    const links = await linksFromForm(ctx.actor, fd);
    const ev = await db.event.create({
      data: { ...parsed.data, ownerId: ctx.actor.id, contacts: { connect: links.contacts }, documents: { connect: links.documents } },
    });
    await grantAttachmentAccess(ctx.actor, links.documents.map((d) => d.id), await eventParticipants(ev.id));
    await logActivity({ actor: ctx.actor, action: "angelegt", area: "kalender", title: ev.title, targetId: ev.id });
    return (await events.get(ctx, ev.id))!;
  },
  async update(ctx, id, input) {
    requirePerm(ctx, "kalender.anlegen");
    const existing = await db.event.findFirst({ where: { id, ...canEdit(ctx.actor, "kalender") } });
    if (!existing) notFound(ctx);
    const current = (await events.get(ctx, id))!;
    const { form, links: fd } = eventForm(ctx, { ...current, ...input });
    const parsed = eventSchema.safeParse(form);
    if (!parsed.success) zodFail(ctx, parsed.error);
    const roomError = await checkRoom(parsed.data, id);
    if (roomError) throw new ApiError(409, "room_conflict", roomError, "roomId");
    const reminderChanged = existing!.reminderAt?.getTime() !== parsed.data.reminderAt?.getTime();
    const links = await linksFromForm(ctx.actor, fd, id);
    await db.event.update({
      where: { id },
      data: { ...parsed.data, ...(reminderChanged && { reminderSentAt: null }), contacts: { set: links.contacts }, documents: { set: links.documents } },
    });
    await grantAttachmentAccess(ctx.actor, links.documents.map((d) => d.id), await eventParticipants(id));
    await logActivity({ actor: ctx.actor, action: "geaendert", area: "kalender", title: parsed.data.title, targetId: id });
    return (await events.get(ctx, id))!;
  },
  async remove(ctx, id) {
    requirePerm(ctx, "kalender.anlegen");
    const ev = await db.event.findFirst({ where: { id, ...canDelete(ctx.actor, "kalender") }, select: { title: true } });
    if (!ev) notFound(ctx);
    await db.event.delete({ where: { id } });
    await logActivity({ actor: ctx.actor, action: "geloescht", area: "kalender", title: ev!.title, targetId: id });
  },
};

// --- Aufgabenlisten ---------------------------------------------------------------------------

const listInclude = { shares: shareSelect, owner: ownerSelect, _count: { select: { todos: true } } } as const;
type ListRec = Awaited<ReturnType<typeof db.todoList.findFirstOrThrow<{ include: typeof listInclude }>>>;
const listJson = (ctx: ApiCtx, l: ListRec): Row => ({
  id: l.id,
  name: l.name,
  color: l.color,
  todoCount: l._count.todos,
  ownerName: l.owner.name,
  access: permissionOf(l, ctx.actor, "aufgaben"),
  createdAt: iso(l.createdAt),
  updatedAt: iso(l.updatedAt),
});
const listName = z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80);

const lists: Resource = {
  key: "listen",
  area: "aufgaben",
  title: "Aufgabenlisten",
  description: "Eigene und für dich freigegebene Aufgabenlisten. Gelöschte Listen landen im Papierkorb der App.",
  writable: true,
  fields: [
    ID,
    { name: "name", type: "string", required: true, description: "Name der Liste" },
    { name: "color", type: "string", readOnly: true, description: "Farbe" },
    { name: "todoCount", type: "integer", readOnly: true, description: "Anzahl Aufgaben" },
    OWNER,
    ACCESS,
    ...TIMES,
  ],
  filters: [Q],
  async list(ctx, q, page) {
    const s = search(q);
    const where = { AND: [canSee(ctx.actor, "aufgaben"), s ? { name: contains(s) } : {}] };
    const [items, total] = await Promise.all([
      db.todoList.findMany({ where, include: listInclude, orderBy: { name: "asc" }, ...page }),
      db.todoList.count({ where }),
    ]);
    return { items: items.map((l) => listJson(ctx, l)), total };
  },
  async get(ctx, id) {
    const l = await db.todoList.findFirst({ where: { AND: [{ id }, canSee(ctx.actor, "aufgaben")] }, include: listInclude });
    return l ? listJson(ctx, l) : null;
  },
  async create(ctx, input) {
    requirePerm(ctx, "aufgaben.anlegen");
    const name = listName.safeParse(input.name ?? "");
    if (!name.success) zodFail(ctx, name.error);
    await checkList(ctx, ctx.actor.id, name.data);
    const l = await db.todoList.create({ data: { name: name.data, ownerId: ctx.actor.id }, include: listInclude });
    await logActivity({ actor: ctx.actor, action: "angelegt", area: "aufgaben", title: `Liste „${l.name}“`, targetId: l.id });
    return listJson(ctx, l);
  },
  async update(ctx, id, input) {
    requirePerm(ctx, "aufgaben.anlegen");
    if (!(await lists.get(ctx, id))) notFound(ctx);
    if (input.name === undefined) return (await lists.get(ctx, id))!;
    const name = listName.safeParse(input.name ?? "");
    if (!name.success) zodFail(ctx, name.error);
    const owner = await db.todoList.findUnique({ where: { id }, select: { ownerId: true } });
    if (owner) await checkList(ctx, owner.ownerId, name.data, id);
    // Umbenennen darf wie in der App nur der Besitzer (bzw. „Alle verwalten“)
    const res = await db.todoList.updateMany({ where: { id, ...canDelete(ctx.actor, "aufgaben") }, data: { name: name.data } });
    if (res.count === 0) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
    await logActivity({ actor: ctx.actor, action: "geaendert", area: "aufgaben", title: `Liste „${name.data}“`, targetId: id });
    return (await lists.get(ctx, id))!;
  },
  async remove(ctx, id) {
    requirePerm(ctx, "aufgaben.anlegen");
    const list = await db.todoList.findFirst({ where: { id, ...canDelete(ctx.actor, "aufgaben") }, include: { shares: true, todos: { include: { assignees: true } } } });
    if (!list) notFound(ctx);
    await moveListToTrash(list!);
    await logActivity({ actor: ctx.actor, action: "geloescht", area: "aufgaben", title: `Liste „${list!.name}“`, targetId: id });
  },
};

// --- Aufgaben ---------------------------------------------------------------------------------

const todoInclude = (ctx: ApiCtx) =>
  ({
    list: { select: { name: true } },
    ...assigneeInclude,
    documents: { where: canSeeDocument(ctx.actor), select: { id: true } },
  }) as const;
type TodoRec = Awaited<ReturnType<typeof db.todo.findFirstOrThrow<{ include: ReturnType<typeof todoInclude> }>>>;
const todoJson = (t: TodoRec): Row => ({
  id: t.id,
  listId: t.listId,
  listName: t.list.name,
  title: t.title,
  notes: t.notes,
  status: t.status,
  priority: t.priority,
  dueDate: day(t.dueDate),
  assigneeIds: t.assignees.map((a) => a.user.id),
  assigneeNames: assigneeNames(t),
  completedAt: iso(t.completedAt),
  documentIds: t.documents.map((d) => d.id),
  createdAt: iso(t.createdAt),
  updatedAt: iso(t.updatedAt),
});

/** Liste für eine neue/verschobene Aufgabe: per ID, sonst per Name (fehlende Liste wird angelegt, praktisch beim Import). */
async function targetList(ctx: ApiCtx, input: Input) {
  if (input.listId) {
    const l = await db.todoList.findFirst({ where: { id: String(input.listId), ...canEdit(ctx.actor, "aufgaben") }, select: { id: true } });
    if (!l) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung für diese Liste."), "listId");
    return l.id;
  }
  if (input.listName) {
    const name = listName.parse(input.listName);
    // Gleicher Name ohne Groß-/Kleinschreibung zählt als dieselbe Liste; eigene Listen zuerst
    const candidates = await db.todoList.findMany({ where: canEdit(ctx.actor, "aufgaben"), select: { id: true, name: true, ownerId: true } });
    const same = candidates.filter((c) => sameKey(c.name) === sameKey(name));
    const l = same.find((c) => c.ownerId === ctx.actor.id) ?? same[0];
    if (l) return l.id;
    return String((await lists.create(ctx, { name })).id);
  }
  throw new ApiError(422, "validation", ctx.tr("Bitte listId oder listName angeben."), "listId");
}

async function todoData(ctx: ApiCtx, d: Input, listId: string, completedAt: Date | null) {
  const parsed = todoSchema.safeParse(formOf({ ...d, status: d.status ?? "OFFEN", priority: d.priority ?? "MITTEL", listId }));
  if (!parsed.success) zodFail(ctx, parsed.error);
  const t = parsed.data;
  if (t.dueDate && !/^\d{4}-\d{2}-\d{2}/.test(t.dueDate)) throw new ApiError(422, "validation", ctx.tr("Ungültiges Datum."), "dueDate");
  // Zuständige ohne Zugriff auf die Liste bekommen wie in der App automatisch eine Freigabe
  const wanted = assigneeIdsFromInput(d);
  let assigneeIds: string[] | undefined;
  if (wanted !== undefined) {
    const r = await resolveAssignees(ctx.actor, listId, wanted);
    if (r.skipped.length)
      throw new ApiError(403, "forbidden", ctx.tr("Nicht zugewiesen (kein Zugriff auf die Liste und du darfst nicht freigeben): {names}", { names: r.skipped.join(", ") }), "assigneeIds");
    assigneeIds = r.ids;
  }
  return {
    title: t.title,
    notes: t.notes || null,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate ? new Date(t.dueDate.slice(0, 10)) : null,
    assigneeIds,
    listId,
    completedAt: t.status === "ERLEDIGT" ? (completedAt ?? new Date()) : null,
  };
}

function assigneeFilter(ctx: ApiCtx, v: string | null) {
  if (!v) return {};
  if (v === "none") return { assignees: { none: {} } };
  return { assignees: { some: { userId: v === "me" ? ctx.actor.id : v } } };
}

const todos: Resource = {
  key: "aufgaben",
  area: "aufgaben",
  title: "Aufgaben",
  description: "Aufgaben aus allen Listen, die du sehen darfst.",
  writable: true,
  fields: [
    ID,
    { name: "listId", type: "string", description: "Liste (ID). Alternativ listName." },
    { name: "listName", type: "string", description: "Name der Liste. Gibt es sie nicht, wird sie angelegt (nur beim Anlegen/Import)." },
    { name: "title", type: "string", required: true, description: "Titel" },
    { name: "notes", type: "string", description: "Notizen" },
    { name: "status", type: "string", enum: statusEnum.options, description: "Status (Standard OFFEN)" },
    { name: "priority", type: "string", enum: priorityEnum.options, description: "Priorität (Standard MITTEL)" },
    { name: "dueDate", type: "string", format: "date", description: "Fällig am (JJJJ-MM-TT)" },
    { name: "assigneeIds", type: "array", description: "Zuständige (Nutzer-IDs). Wer die Liste nicht sehen kann, bekommt automatisch eine Freigabe. In CSV durch Komma getrennt; einzelnes assigneeId geht weiterhin." },
    { name: "assigneeNames", type: "array", readOnly: true, description: "Zuständige (Namen)" },
    { name: "assigneeId", type: "string", writeOnly: true, description: "Veraltet: eine einzelne zuständige Person (Nutzer-ID). Bitte assigneeIds verwenden." },
    { name: "completedAt", type: "string", format: "date-time", readOnly: true, description: "Erledigt am" },
    { name: "documentIds", type: "array", readOnly: true, description: "Angehängte Dokumente (IDs)" },
    ...TIMES,
  ],
  filters: [
    Q,
    { name: "listId", description: "Nur diese Liste" },
    { name: "status", description: "Nur dieser Status", enum: statusEnum.options },
    { name: "priority", description: "Nur diese Priorität", enum: priorityEnum.options },
    { name: "assignee", description: "„me“ = nur mir zugewiesene, „none“ = nicht zugewiesene, sonst Nutzer-ID" },
    { name: "dueBefore", description: "Fällig bis einschließlich", format: "date" },
  ],
  async list(ctx, q, page) {
    const s = search(q);
    const status = statusEnum.safeParse(q.get("status"));
    const priority = priorityEnum.safeParse(q.get("priority"));
    const dueBefore = parseDate(ctx, q.get("dueBefore"), "dueBefore");
    const where = {
      AND: [
        { list: canSee(ctx.actor, "aufgaben") },
        s ? { OR: [{ title: contains(s) }, { notes: contains(s) }] } : {},
        q.get("listId") ? { listId: q.get("listId")! } : {},
        status.success ? { status: status.data } : {},
        priority.success ? { priority: priority.data } : {},
        assigneeFilter(ctx, q.get("assignee")),
        dueBefore ? { dueDate: { lte: dueBefore } } : {},
      ],
    };
    const [items, total] = await Promise.all([
      db.todo.findMany({ where, include: todoInclude(ctx), orderBy: [{ listId: "asc" }, { position: "asc" }, { createdAt: "asc" }], ...page }),
      db.todo.count({ where }),
    ]);
    return { items: items.map(todoJson), total };
  },
  async get(ctx, id) {
    const t = await db.todo.findFirst({ where: { id, list: canSee(ctx.actor, "aufgaben") }, include: todoInclude(ctx) });
    return t ? todoJson(t) : null;
  },
  async create(ctx, input) {
    requirePerm(ctx, "aufgaben.anlegen");
    const listId = await targetList(ctx, input);
    const { assigneeIds, ...data } = await todoData(ctx, input, listId, null);
    await checkTodo(ctx, listId, data.title);
    const t = await db.todo.create({
      data: { ...data, createdById: ctx.actor.id, assignees: { create: (assigneeIds ?? []).map((userId) => ({ userId })) } },
    });
    await logActivity({ actor: ctx.actor, action: "angelegt", area: "aufgaben", title: t.title, targetId: t.id });
    return (await todos.get(ctx, t.id))!;
  },
  async update(ctx, id, input) {
    requirePerm(ctx, "aufgaben.anlegen");
    const existing = await db.todo.findFirst({ where: { id, list: canEdit(ctx.actor, "aufgaben") } });
    if (!existing) notFound(ctx);
    const current = (await todos.get(ctx, id))!;
    const merged = { ...current, ...input };
    // Altes Feld assigneeId (eine Person) ersetzt die bisherigen Zuständigen
    if (input.assigneeIds === undefined && input.assigneeId !== undefined) merged.assigneeIds = input.assigneeId ? [input.assigneeId] : [];
    const listId = input.listId && input.listId !== existing!.listId ? await targetList(ctx, { listId: input.listId }) : existing!.listId;
    const { assigneeIds, ...data } = await todoData(ctx, merged, listId, existing!.completedAt);
    await checkTodo(ctx, listId, data.title, id);
    await db.todo.update({ where: { id }, data: { ...data, ...(assigneeIds && { assignees: setAssignees(assigneeIds) }) } });
    await logActivity({
      actor: ctx.actor,
      action: data.status !== existing!.status ? "status" : "geaendert",
      area: "aufgaben",
      title: data.title,
      targetId: id,
    });
    return (await todos.get(ctx, id))!;
  },
  async remove(ctx, id) {
    requirePerm(ctx, "aufgaben.anlegen");
    const t = await db.todo.findFirst({ where: { id, list: canEdit(ctx.actor, "aufgaben") } });
    if (!t) notFound(ctx);
    await db.todo.delete({ where: { id } });
    await logActivity({ actor: ctx.actor, action: "geloescht", area: "aufgaben", title: t!.title, targetId: id });
  },
};

// --- Dokumente --------------------------------------------------------------------------------

const docInclude = { shares: shareSelect, owner: ownerSelect } as const;
type DocRec = Awaited<ReturnType<typeof db.document.findFirstOrThrow<{ include: typeof docInclude }>>>;
const docJson = (ctx: ApiCtx, d: DocRec, paths: Map<string, string>): Row => ({
  id: d.id,
  name: d.name,
  description: d.description,
  folder: d.folderId ? (paths.get(d.folderId) ?? "") : "",
  folderId: d.folderId,
  tags: d.tags,
  isTemplate: d.isTemplate,
  forAll: d.forAll,
  mimeType: d.mimeType,
  size: d.size,
  version: d.version,
  downloadUrl: `/api/v1/dokumente/${d.id}/datei`,
  ownerName: d.owner.name,
  access: d.isTemplate ? (ctx.actor.perms.has("vorlagen") ? "owner" : "read") : permissionOf(d, ctx.actor, "dokumente"),
  createdAt: iso(d.createdAt),
  updatedAt: iso(d.updatedAt),
});
const docMeta = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(255),
  description: z.string().trim().max(2000).nullish(),
});

/** Filter ?folder=Pfad: Ordner im eigenen Baum (ohne Unterordner), leer = oberste Ebene. */
async function folderFilter(ctx: ApiCtx, path: string) {
  const parts = splitPath(path);
  if (parts.length === 0) return { folderId: null, isTemplate: false, ownerId: ctx.actor.id };
  let parentId: string | null = null;
  for (const name of parts) {
    const f = await siblingNamed(ctx.actor.id, parentId, name);
    if (!f) return { id: "__kein_ordner__" };
    parentId = f.id;
  }
  return { folderId: parentId, isTemplate: false };
}

const documents: Resource = {
  key: "dokumente",
  area: "dokumente",
  title: "Dokumente",
  description: "Eigene, freigegebene Dokumente und Vorlagen. Hochladen per multipart/form-data (Feld „files“), Datei abrufen über /dokumente/{id}/datei.",
  writable: true,
  upload: true,
  fields: [
    ID,
    { name: "name", type: "string", required: true, description: "Dateiname" },
    { name: "description", type: "string", description: "Beschreibung" },
    { name: "folder", type: "string", description: "Ordner-Pfad im Baum des Besitzers, Ebenen mit / getrennt, z. B. „Finanzen/Steuern 2026“. Fehlende Ordner werden angelegt. Leer = oberste Ebene" },
    { name: "folderId", type: "string", readOnly: true, description: "ID des Ordners (null = oberste Ebene)" },
    { name: "tags", type: "array", description: "Schlagworte" },
    { name: "isTemplate", type: "boolean", readOnly: true, description: "Zentrale Vorlage" },
    { name: "forAll", type: "boolean", readOnly: true, description: "Ablage „Für alle“ (für alle sichtbar)" },
    { name: "mimeType", type: "string", readOnly: true, description: "Dateityp" },
    { name: "size", type: "integer", readOnly: true, description: "Größe in Bytes" },
    { name: "version", type: "integer", readOnly: true, description: "Nummer der aktuellen Fassung. Neue Version: POST /dokumente/{id}/datei, Verlauf: GET /dokumente/{id}/versionen" },
    { name: "downloadUrl", type: "string", readOnly: true, description: "Adresse zum Herunterladen" },
    OWNER,
    ACCESS,
    ...TIMES,
  ],
  filters: [Q, { name: "folder", description: "Nur dieser Ordner (Pfad im eigenen Baum, z. B. Finanzen/Steuern; leer = oberste Ebene), ohne Unterordner" }, { name: "tag", description: "Nur mit diesem Schlagwort" }, { name: "templates", description: "true = nur Vorlagen" }],
  async list(ctx, q, page) {
    const s = search(q);
    const where = {
      AND: [
        canSeeDocument(ctx.actor),
        s ? { OR: [{ name: contains(s) }, { description: contains(s) }, { tags: { has: s.toLowerCase() } }] } : {},
        q.has("folder") ? await folderFilter(ctx, q.get("folder")!) : {},
        q.get("tag") ? { tags: { has: q.get("tag")!.toLowerCase() } } : {},
        q.get("templates") === "true" ? { isTemplate: true } : {},
      ],
    };
    const [items, total] = await Promise.all([
      db.document.findMany({ where, include: docInclude, orderBy: [{ folderId: "asc" }, { name: "asc" }], ...page }),
      db.document.count({ where }),
    ]);
    const paths = await folderPaths(items.map((d) => d.folderId));
    return { items: items.map((d) => docJson(ctx, d, paths)), total };
  },
  async get(ctx, id) {
    const d = await db.document.findFirst({ where: { AND: [{ id }, canSeeDocument(ctx.actor)] }, include: docInclude });
    return d ? docJson(ctx, d, await folderPaths([d.folderId])) : null;
  },
  async create(ctx) {
    throw new ApiError(415, "upload_required", ctx.tr("Neue Dokumente bitte als Datei hochladen (multipart/form-data, Feld „files“)."));
  },
  async update(ctx, id, input) {
    requirePerm(ctx, "dokumente.sehen");
    const current = await documents.get(ctx, id);
    if (!current) notFound(ctx);
    const merged = { ...current, ...input };
    const meta = docMeta.safeParse(merged);
    if (!meta.success) zodFail(ctx, meta.error);
    const docOwner = await db.document.findUnique({ where: { id }, select: { ownerId: true } });
    // Ordner nur ändern, wenn er mitgeschickt wurde und sich der Pfad ändert (legt fehlende Ebenen an)
    const folderChanged = "folder" in input && String(input.folder ?? "") !== current!.folder;
    const editable = await db.document.count({ where: { AND: [{ id }, editWhere(ctx.actor)] } });
    if (editable === 0) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
    const folderId = folderChanged && !current!.isTemplate ? await ensureFolderPath(docOwner!.ownerId, input.folder) : undefined;
    const res = await db.document.updateMany({
      where: { AND: [{ id }, editWhere(ctx.actor)] },
      data: {
        name: meta.data.name,
        description: meta.data.description || null,
        ...(folderId !== undefined && { folderId }),
        tags: parseTags(Array.isArray(merged.tags) ? merged.tags.join(",") : merged.tags),
      },
    });
    if (res.count === 0) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
    await logActivity({ actor: ctx.actor, action: "geaendert", area: "dokumente", title: meta.data.name, targetId: id });
    return (await documents.get(ctx, id))!;
  },
  async remove(ctx, id) {
    const doc = await db.document.findFirst({ where: { AND: [{ id }, deleteWhere(ctx.actor)] } });
    if (!doc) notFound(ctx);
    const keys = await versionKeys([id]);
    await storage.remove(doc!.storageKey);
    await db.document.delete({ where: { id } });
    for (const k of keys) await storage.remove(k).catch(() => undefined);
    await logActivity({ actor: ctx.actor, action: "geloescht", area: "dokumente", title: doc!.name, targetId: id });
  },
};

/** Dateien hochladen (gleiche Typ- und Größenprüfung wie in der App). */
export async function uploadDocuments(ctx: ApiCtx, form: FormData) {
  requirePerm(ctx, "dokumente.anlegen");
  const files = [...form.getAll("files"), ...form.getAll("file")].filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) throw new ApiError(422, "validation", ctx.tr("Bitte mindestens eine Datei auswählen."), "files");
  if (files.length > 50) throw new ApiError(422, "validation", ctx.tr("Höchstens {n} Dateien auf einmal.", { n: 50 }), "files");
  const err = checkFiles(files, ctx.tr);
  if (err) throw new ApiError(422, "validation", err, "files");
  const folderId = await ensureFolderPath(ctx.actor.id, form.get("folder"));
  const tags = parseTags(form.get("tags"));
  const out: Row[] = [];
  for (const f of files) out.push((await documents.get(ctx, (await saveUpload(ctx.actor, f, { folderId, tags })).id))!);
  return out;
}

// --- Räume ------------------------------------------------------------------------------------

type RoomRec = { id: string; name: string; capacity: number | null; description: string | null; createdAt: Date };
const roomJson = (r: RoomRec, free?: boolean): Row => ({
  id: r.id,
  name: r.name,
  capacity: r.capacity,
  description: r.description,
  ...(free !== undefined && { free }),
  createdAt: iso(r.createdAt),
});

function requireAdmin(ctx: ApiCtx) {
  if (ctx.actor.role !== "admin") throw new ApiError(403, "forbidden", ctx.tr("Räume pflegen nur Administratoren."));
}

const rooms: Resource = {
  key: "raeume",
  area: "raeume",
  title: "Räume",
  description: "Besprechungsräume. Mit from und to wird angezeigt, ob der Raum in dieser Zeit frei ist. Anlegen, Ändern und Löschen nur für Administratoren.",
  writable: true,
  fields: [
    ID,
    { name: "name", type: "string", required: true, description: "Name (eindeutig)" },
    { name: "capacity", type: "integer", description: "Plätze" },
    { name: "description", type: "string", description: "Beschreibung" },
    { name: "free", type: "boolean", readOnly: true, description: "Frei im Zeitraum from–to (nur mit from und to)" },
    { name: "createdAt", type: "string", format: "date-time", readOnly: true, description: "Angelegt am" },
  ],
  filters: [Q, { name: "from", description: "Beginn des Zeitraums für „free“", format: "date-time" }, { name: "to", description: "Ende des Zeitraums für „free“", format: "date-time" }],
  async list(ctx, q, page) {
    const s = search(q);
    const where = s ? { name: contains(s) } : {};
    const from = parseDate(ctx, q.get("from"), "from");
    const to = parseDate(ctx, q.get("to"), "to");
    const [items, total, busy] = await Promise.all([
      db.room.findMany({ where, orderBy: { name: "asc" }, ...page }),
      db.room.count({ where }),
      from && to && to > from ? roomBookings(ctx.actor, from, to) : null,
    ]);
    return { items: items.map((r) => roomJson(r, busy ? !busy.get(r.id)?.length : undefined)), total };
  },
  async get(_ctx, id) {
    const r = await db.room.findUnique({ where: { id } });
    return r ? roomJson(r) : null;
  },
  async create(ctx, input) {
    requireAdmin(ctx);
    const parsed = roomSchema.safeParse(formOf(input, rooms.fields));
    if (!parsed.success) zodFail(ctx, parsed.error);
    if (await findRoomDuplicate(parsed.data.name))
      throw new ApiError(409, "duplicate", ctx.tr("Einen Raum mit diesem Namen gibt es schon."), "name");
    const r = await db.room.create({ data: parsed.data });
    await logActivity({ actor: ctx.actor, action: "angelegt", area: "kalender", title: `Raum „${r.name}“` });
    return roomJson(r);
  },
  async update(ctx, id, input) {
    requireAdmin(ctx);
    const current = await rooms.get(ctx, id);
    if (!current) notFound(ctx);
    const parsed = roomSchema.safeParse(formOf({ ...current, ...input }));
    if (!parsed.success) zodFail(ctx, parsed.error);
    const clash = await findRoomDuplicate(parsed.data.name, id);
    if (clash) throw new ApiError(409, "duplicate", ctx.tr("Einen Raum mit diesem Namen gibt es schon."), "name");
    const r = await db.room.update({ where: { id }, data: parsed.data });
    await logActivity({ actor: ctx.actor, action: "geaendert", area: "kalender", title: `Raum „${r.name}“` });
    return roomJson(r);
  },
  async remove(ctx, id) {
    requireAdmin(ctx);
    const r = await db.room.delete({ where: { id } }).catch(() => null);
    if (!r) notFound(ctx);
    await logActivity({ actor: ctx.actor, action: "geloescht", area: "kalender", title: `Raum „${r!.name}“` });
  },
};

// --- Team (Nutzerprofile) ---------------------------------------------------------------------

const teamJson = (m: TeamMember): Row => ({
  id: m.id,
  firstName: m.firstName,
  lastName: m.lastName,
  name: m.name,
  username: m.username,
  company: m.company,
  position: m.position,
  email: m.email,
  phone: m.phone,
  mobile: m.mobile,
  street: m.street,
  postalCode: m.postalCode,
  city: m.city,
  birthday: day(m.birthday),
  role: m.role,
});

const readOnlyTeam = (ctx: ApiCtx): never => {
  throw new ApiError(405, "read_only", ctx.tr("Team-Profile sind nur lesbar. Jeder pflegt sein Profil in der App unter Einstellungen."));
};

const team: Resource = {
  key: "team",
  area: "kontakte",
  title: "Team",
  description: "Alle Nutzer der App mit denselben Feldern wie Kontakte. Als privat markierte Felder sind leer (außer für Admins und das eigene Profil). Nur lesen.",
  writable: false,
  readOnly: true,
  fields: [
    ID,
    { name: "firstName", type: "string", readOnly: true, description: "Vorname" },
    { name: "lastName", type: "string", readOnly: true, description: "Nachname" },
    { name: "name", type: "string", readOnly: true, description: "Anzeigename" },
    { name: "username", type: "string", readOnly: true, description: "Benutzername" },
    { name: "company", type: "string", readOnly: true, description: "Firma" },
    { name: "position", type: "string", readOnly: true, description: "Funktion oder Abteilung" },
    { name: "email", type: "string", format: "email", readOnly: true, description: "E-Mail" },
    { name: "phone", type: "string", readOnly: true, description: "Telefon" },
    { name: "mobile", type: "string", readOnly: true, description: "Mobil" },
    { name: "street", type: "string", readOnly: true, description: "Straße" },
    { name: "postalCode", type: "string", readOnly: true, description: "PLZ" },
    { name: "city", type: "string", readOnly: true, description: "Ort" },
    { name: "birthday", type: "string", format: "date", readOnly: true, description: "Geburtstag (JJJJ-MM-TT)" },
    { name: "role", type: "string", enum: ["admin", "user", "guest"], readOnly: true, description: "Rolle" },
  ],
  filters: [Q],
  async list(ctx, q, page) {
    requirePerm(ctx, "kontakte.sehen");
    const terms = (search(q) ?? "").split(/\s+/).filter(Boolean).slice(0, 5);
    const all = await searchTeam(ctx.actor, terms);
    const items = page ? all.slice(page.skip, page.skip + page.take) : all;
    return { items: items.map(teamJson), total: all.length };
  },
  async get(ctx, id) {
    requirePerm(ctx, "kontakte.sehen");
    const m = await getTeamMember(ctx.actor, id);
    return m && teamJson(m);
  },
  create: async (ctx) => readOnlyTeam(ctx),
  update: async (ctx) => readOnlyTeam(ctx),
  remove: async (ctx) => readOnlyTeam(ctx),
};

export const RESOURCES: Resource[] = [contacts, team, events, lists, todos, documents, rooms];

export function resourceOf(ctx: ApiCtx | null, key: string) {
  const r = RESOURCES.find((x) => x.key === key);
  if (!r) throw new ApiError(404, "not_found", (ctx?.tr ?? ((s: string) => s))("Unbekannter Bereich."));
  return r;
}

/** Spalten für CSV-Export und -Vorlage */
export const columnsOf = (r: Resource) => r.fields.filter((f) => f.name !== "free" && !f.writeOnly).map((f) => f.name);
