import { addDays, addMonths, addWeeks, addYears, getDay, getDaysInMonth, isWeekend, startOfMonth } from "date-fns";
import { computeReminderAt } from "@/lib/reminders";
import { makeT, type Tr } from "@/lib/i18n";

/** Serientermine: Der gespeicherte Termin ist das erste Vorkommen, weitere werden beim Anzeigen berechnet. */
export const RECURRENCES = [
  { value: "", label: "Keine Wiederholung" },
  { value: "taeglich", label: "Täglich" },
  { value: "werktags", label: "Werktags (Mo–Fr)" },
  { value: "woechentlich", label: "Wöchentlich" },
  { value: "zweiwoechentlich", label: "Alle 2 Wochen" },
  { value: "monatlich", label: "Monatlich (gleicher Tag)" },
  { value: "monatlich_wochentag", label: "Monatlich (z. B. jeder 1. Montag)" },
  { value: "monatlich_letzter", label: "Monatlich (z. B. letzter Freitag)" },
  { value: "monatlich_letzter_tag", label: "Monatlich (letzter Tag im Monat)" },
  { value: "quartalsweise", label: "Quartalsweise (alle 3 Monate)" },
  { value: "halbjaehrlich", label: "Halbjährlich" },
  { value: "jaehrlich", label: "Jährlich" },
] as const;

export type Recurrence = Exclude<(typeof RECURRENCES)[number]["value"], "">;

export const isRecurrence = (v: unknown): v is Recurrence =>
  typeof v === "string" && v !== "" && RECURRENCES.some((r) => r.value === v);

const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const ORDINAL = ["1.", "2.", "3.", "4.", "5."];

/** Alle Varianten von „Monatlich“ (Auswahl im kleinen Popup) */
export const MONTHLY = ["monatlich", "monatlich_wochentag", "monatlich_letzter", "monatlich_letzter_tag"] as const;
export const isMonthly = (v: string) => (MONTHLY as readonly string[]).includes(v);

/** Lesbare Beschreibung, mit Startdatum genauer (z. B. „Jeden 1. Montag im Monat“). */
export function recurrenceLabel(r: string | null, start?: Date, tr: Tr = makeT("de")) {
  if (!r || !isRecurrence(r)) return null;
  if (start && r === "monatlich_wochentag")
    return tr("Jeden {n} {day} im Monat", {
      n: tr(ORDINAL[Math.floor((start.getDate() - 1) / 7)]),
      day: tr(WEEKDAYS[getDay(start)]),
    });
  if (start && r === "monatlich_letzter") return tr("Jeden letzten {day} im Monat", { day: tr(WEEKDAYS[getDay(start)]) });
  if (start && r === "monatlich") return tr("Monatlich am {n}.", { n: start.getDate() });
  if (r === "monatlich_letzter_tag") return tr("Monatlich am letzten Tag");
  return tr(RECURRENCES.find((x) => x.value === r)!.label);
}

/** n-ter (0-basiert) bzw. letzter Wochentag wd im Monat von m, mit Uhrzeit von time. */
function weekdayInMonth(m: Date, wd: number, nth: number | "last", time: Date) {
  const first = startOfMonth(m);
  let day: number;
  if (nth === "last") {
    const lastDay = getDaysInMonth(first);
    const lastWd = getDay(new Date(first.getFullYear(), first.getMonth(), lastDay));
    day = lastDay - ((lastWd - wd + 7) % 7);
  } else {
    day = 1 + ((wd - getDay(first) + 7) % 7) + 7 * nth;
    if (day > getDaysInMonth(first)) return null; // z. B. kein 5. Montag in diesem Monat
  }
  const d = new Date(first.getFullYear(), first.getMonth(), day);
  d.setHours(time.getHours(), time.getMinutes(), time.getSeconds(), 0);
  return d;
}

/** Beginn aller Vorkommen in zeitlicher Reihenfolge (ohne Ende; der Aufrufer bricht ab). */
function* starts(start: Date, r: Recurrence): Generator<Date> {
  const simple: Partial<Record<Recurrence, (d: Date, n: number) => Date>> = {
    taeglich: addDays,
    woechentlich: addWeeks,
    zweiwoechentlich: (d, n) => addWeeks(d, 2 * n),
    monatlich: addMonths,
    quartalsweise: (d, n) => addMonths(d, 3 * n),
    halbjaehrlich: (d, n) => addMonths(d, 6 * n),
    jaehrlich: addYears,
  };
  const f = simple[r];
  if (f) {
    for (let n = 0; n < MAX; n++) yield f(start, n);
    return;
  }
  if (r === "monatlich_letzter_tag") {
    yield start;
    for (let n = 1; n < MAX; n++) {
      const m = addMonths(startOfMonth(start), n);
      const d = new Date(m.getFullYear(), m.getMonth(), getDaysInMonth(m));
      d.setHours(start.getHours(), start.getMinutes(), start.getSeconds(), 0);
      yield d;
    }
    return;
  }
  if (r === "werktags") {
    yield start;
    let d = start;
    for (let n = 0; n < MAX; n++) {
      d = addDays(d, 1);
      if (!isWeekend(d)) yield d;
    }
    return;
  }
  const wd = getDay(start);
  const nth = r === "monatlich_letzter" ? "last" : Math.floor((start.getDate() - 1) / 7);
  yield start;
  for (let n = 1; n < MAX; n++) {
    const d = weekdayInMonth(addMonths(startOfMonth(start), n), wd, nth, start);
    if (d) yield d;
  }
}

type Series = { start: Date; end: Date; recurrence: string | null; recurrenceUntil: Date | null };

const MAX = 2000;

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
  for (const start of starts(ev.start, ev.recurrence)) {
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
  for (const start of starts(ev.start, ev.recurrence)) {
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
