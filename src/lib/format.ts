import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday } from "date-fns";
import { de } from "date-fns/locale";

export const fmt = (d: Date, pattern: string) => format(d, pattern, { locale: de });

export function relativeDay(d: Date) {
  if (isToday(d)) return "Heute";
  if (isTomorrow(d)) return "Morgen";
  if (isYesterday(d)) return "Gestern";
  return fmt(d, "EEE, d. MMM");
}

export function fromNow(d: Date) {
  return formatDistanceToNowStrict(d, { locale: de, addSuffix: true });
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
