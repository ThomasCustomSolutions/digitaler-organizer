import { makeT, type Tr } from "@/lib/i18n";

export const reminderOptions = [
  { value: "", label: "Keine Erinnerung" },
  { value: "0", label: "Zum Beginn" },
  { value: "5", label: "5 Minuten vorher" },
  { value: "15", label: "15 Minuten vorher" },
  { value: "30", label: "30 Minuten vorher" },
  { value: "60", label: "1 Stunde vorher" },
  { value: "120", label: "2 Stunden vorher" },
  { value: "1440", label: "1 Tag vorher" },
  { value: "2880", label: "2 Tage vorher" },
  { value: "10080", label: "1 Woche vorher" },
];

/** Einheiten für eigene Erinnerungszeiten (Faktor in Minuten). */
export const REMINDER_UNITS = [
  { value: 1, label: "Minuten" },
  { value: 60, label: "Stunden" },
  { value: 1440, label: "Tage" },
  { value: 10080, label: "Wochen" },
] as const;

/** Größte Einheit, in der die Minuten glatt aufgehen (für das Formular). */
export function splitReminder(minutes: number) {
  const unit = [...REMINDER_UNITS].reverse().find((u) => minutes % u.value === 0 && minutes >= u.value) ?? REMINDER_UNITS[0];
  return { amount: minutes / unit.value, unit: unit.value };
}

export function reminderLabel(minutes: number | null, tr: Tr = makeT("de")) {
  if (minutes === null) return null;
  const preset = reminderOptions.find((o) => o.value === String(minutes));
  if (preset) return tr(preset.label);
  const { amount, unit } = splitReminder(minutes);
  const names: Record<number, [string, string]> = {
    1: ["Minute|Einheit", "Minuten"],
    60: ["Stunde|Einheit", "Stunden"],
    1440: ["Tag|Einheit", "Tage"],
    10080: ["Woche|Einheit", "Wochen"],
  };
  return tr("{amount} {unit} vorher", { amount, unit: tr(names[unit][amount === 1 ? 0 : 1]) });
}

/**
 * Berechnet den Erinnerungszeitpunkt. Bei ganztägigen Terminen gilt
 * 8:00 Uhr am Termintag als Bezugspunkt, damit niemand nachts geweckt wird.
 */
export function computeReminderAt(start: Date, allDay: boolean, minutes: number | null) {
  if (minutes === null) return null;
  const base = new Date(start);
  if (allDay) base.setHours(8, 0, 0, 0);
  return new Date(base.getTime() - minutes * 60_000);
}
