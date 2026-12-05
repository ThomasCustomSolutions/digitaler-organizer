import { addDays, addMonths, addWeeks, addYears } from "date-fns";
import { computeReminderAt } from "@/lib/reminders";

/** Serientermine: Der gespeicherte Termin ist das erste Vorkommen, weitere werden beim Anzeigen berechnet. */
export const RECURRENCES = [
  { value: "", label: "Keine Wiederholung" },
  { value: "taeglich", label: "Täglich" },
  { value: "woechentlich", label: "Wöchentlich" },
  { value: "zweiwoechentlich", label: "Alle 2 Wochen" },
  { value: "monatlich", label: "Monatlich" },
  { value: "jaehrlich", label: "Jährlich" },
] as const;

export type Recurrence = Exclude<(typeof RECURRENCES)[number]["value"], "">;

export const isRecurrence = (v: unknown): v is Recurrence =>
  typeof v === "string" && v !== "" && RECURRENCES.some((r) => r.value === v);

export const recurrenceLabel = (r: string | null) => RECURRENCES.find((x) => x.value === r && r)?.label ?? null;

const step: Record<Recurrence, (d: Date, n: number) => Date> = {
  taeglich: addDays,
  woechentlich: addWeeks,
  zweiwoechentlich: (d, n) => addWeeks(d, 2 * n),
  monatlich: addMonths,
  jaehrlich: addYears,
};

type Series = { start: Date; end: Date; recurrence: string | null; recurrenceUntil: Date | null };

const MAX = 1000;

/**
 * Serien ohne Enddatum enden nach einem Jahr (sonst füllt z. B. eine tägliche Serie
 * den Kalender endlos). Jährliche Serien (Jahrestage) laufen weiter.
 */
export function defaultSeriesEnd(start: Date, recurrence: Recurrence) {
  return recurrence === "jaehrlich" ? null : addYears(start, 1);
}

const seriesEnd = (ev: Series & { recurrence: Recurrence }) =>
  ev.recurrenceUntil ?? defaultSeriesEnd(ev.start, ev.recurrence);

/** Alle Vorkommen (Beginn/Ende), die den Zeitraum [from, to] berühren. */
export function occurrencesBetween(ev: Series, from: Date, to: Date) {
  if (!isRecurrence(ev.recurrence)) return ev.start <= to && ev.end >= from ? [{ start: ev.start, end: ev.end }] : [];
  const duration = ev.end.getTime() - ev.start.getTime();
  const out: { start: Date; end: Date }[] = [];
  const until = seriesEnd(ev as Series & { recurrence: Recurrence });
  for (let n = 0; n < MAX; n++) {
    const start = step[ev.recurrence](ev.start, n);
    if (start > to || (until && start > until)) break;
    const end = new Date(start.getTime() + duration);
    if (end >= from) out.push({ start, end });
  }
  return out;
}

/** Prisma-Bedingung: Termin (oder eine seiner Wiederholungen) kann im Zeitraum liegen. */
export function overlapsRange(from: Date, to: Date) {
  return {
    OR: [
      { recurrence: null, start: { lte: to }, end: { gte: from } },
      {
        recurrence: { not: null },
        start: { lte: to },
        OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: from } }],
      },
    ],
  };
}

/** Termine in einzelne Vorkommen auflösen, sortiert (ganztägige zuerst, dann nach Beginn). */
export function expandEvents<T extends Series & { id: string; allDay: boolean }>(events: T[], from: Date, to: Date) {
  return events
    .flatMap((e) =>
      occurrencesBetween(e, from, to).map((o) => ({
        ...e,
        start: o.start,
        end: o.end,
        key: `${e.id}-${o.start.getTime()}`,
      })),
    )
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
}

/** Nächster Erinnerungszeitpunkt ab "after" (für Serien), sonst null. */
export function nextReminderAt(
  ev: Series & { allDay: boolean; reminderMinutes: number | null },
  after: Date,
): Date | null {
  if (ev.reminderMinutes === null) return null;
  if (!isRecurrence(ev.recurrence)) return computeReminderAt(ev.start, ev.allDay, ev.reminderMinutes);
  const until = seriesEnd(ev as Series & { recurrence: Recurrence });
  for (let n = 0; n < MAX; n++) {
    const start = step[ev.recurrence](ev.start, n);
    if (until && start > until) return null;
    const at = computeReminderAt(start, ev.allDay, ev.reminderMinutes)!;
    if (at > after) return at;
  }
  return null;
}

/** Das Vorkommen, zu dem ein Erinnerungszeitpunkt gehört. */
export function occurrenceForReminder(
  ev: Series & { allDay: boolean; reminderMinutes: number | null },
  reminderAt: Date,
) {
  if (ev.reminderMinutes === null || !isRecurrence(ev.recurrence)) return { start: ev.start, end: ev.end };
  const span = (ev.reminderMinutes + 2 * 24 * 60) * 60_000;
  const hit = occurrencesBetween(ev, new Date(reminderAt.getTime() - span), new Date(reminderAt.getTime() + span)).find(
    (o) =>
      Math.abs(computeReminderAt(o.start, ev.allDay, ev.reminderMinutes)!.getTime() - reminderAt.getTime()) < 60_000,
  );
  return hit ?? { start: ev.start, end: ev.end };
}
