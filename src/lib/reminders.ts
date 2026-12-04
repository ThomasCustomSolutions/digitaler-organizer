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

export function reminderLabel(minutes: number | null) {
  if (minutes === null) return null;
  return reminderOptions.find((o) => o.value === String(minutes))?.label ?? `${minutes} Minuten vorher`;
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
