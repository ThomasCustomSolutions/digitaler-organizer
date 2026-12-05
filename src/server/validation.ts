import "server-only";
import { z } from "zod";
import { isCategory } from "@/lib/categories";
import { defaultSeriesEnd, isRecurrence, nextReminderAt } from "@/lib/recurrence";

/**
 * Prüfregeln für Einträge. Gemeinsam genutzt von den Formularen der App (Server Actions)
 * und der REST-API, damit überall dieselben Pflichtfelder und Grenzen gelten.
 * Eingaben sind Formularwerte (Strings); die API übersetzt JSON vorher in diese Form.
 */
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

const email = z
  .string()
  .trim()
  .max(200)
  .refine((v) => !v || z.email().safeParse(v).success, "Die E-Mail-Adresse ist ungültig.")
  .transform((v) => v || null);

/** Gemeinsame Personenfelder von Kontakten und Nutzerprofilen (siehe src/lib/person.ts) */
export const personSchema = z.object({
  firstName: z.string().trim().min(1, "Bitte einen Vornamen oder Namen eingeben.").max(100),
  lastName: z.string().trim().max(100).default(""),
  company: opt(150),
  position: opt(100),
  phone: opt(50),
  mobile: opt(50),
  street: opt(150),
  postalCode: opt(20),
  city: opt(100),
  birthday: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(v) : null))
    .refine((d) => !d || !isNaN(d.getTime()), "Ungültiges Datum."),
});

export const contactSchema = personSchema.extend({
  email,
  notes: opt(5000),
  favorite: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export const eventSchema = z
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

export const statusEnum = z.enum(["OFFEN", "IN_ARBEIT", "ERLEDIGT"]);
export const priorityEnum = z.enum(["NIEDRIG", "MITTEL", "HOCH"]);

export const todoSchema = z.object({
  title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(200),
  notes: z.string().trim().max(5000).optional(),
  status: statusEnum,
  priority: priorityEnum,
  dueDate: z.string().optional(),
  assigneeId: z.string().optional(),
  listId: z.string().min(1),
});

export const roomSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(100),
  capacity: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, Math.min(10000, Math.round(Number(v)) || 1)) : null)),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
});

export function parseTags(v: unknown) {
  return [
    ...new Set(
      String(v ?? "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .map((t) => t.slice(0, 40)),
    ),
  ].slice(0, 20);
}
