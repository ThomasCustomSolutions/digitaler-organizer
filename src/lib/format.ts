import { format, formatDistanceStrict, isToday, isTomorrow, isYesterday } from "date-fns";
import { de } from "date-fns/locale";

export const fmt = (d: Date, pattern: string) => format(d, pattern, { locale: de });

export function relativeDay(d: Date) {
  if (isToday(d)) return "Heute";
  if (isTomorrow(d)) return "Morgen";
  if (isYesterday(d)) return "Gestern";
  return fmt(d, "EEE, d. MMM");
}

/** „in 5 Minuten“, „vor 2 Stunden“ – ohne Sekunden (unter einer Minute: „gleich“ bzw. „gerade eben“). */
export function fromNow(d: Date, now = new Date()) {
  const diff = d.getTime() - now.getTime();
  if (Math.abs(diff) < 60_000) return diff > 0 ? "gleich" : "gerade eben";
  const minutes = Math.abs(diff) < 3_600_000;
  return formatDistanceStrict(d, now, {
    locale: de,
    addSuffix: true,
    ...(minutes ? { unit: "minute" as const, roundingMethod: diff > 0 ? ("ceil" as const) : ("floor" as const) } : {}),
  });
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** Wert für <input type="date"> */
export const toDateInput = (d?: Date | null) => (d ? format(d, "yyyy-MM-dd") : "");
/** Wert für <input type="datetime-local"> */
export const toDateTimeInput = (d?: Date | null) => (d ? format(d, "yyyy-MM-dd'T'HH:mm") : "");

/** Kalendertag als reiner Datumswert (UTC-Mitternacht), passend zu @db.Date-Feldern wie dueDate. */
export const dateOnly = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
