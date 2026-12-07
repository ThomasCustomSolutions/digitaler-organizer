/**
 * Spalten der Aufgabentabelle (Listenansicht): Breiten und Reihenfolge pro Nutzer.
 * Gespeichert in User.todoColumns als { widths: { due: 180, … }, order: ["title", "due", …] }.
 * Ältere Einträge (bis 1.29.1) waren nur Breiten samt der früheren Spalte „Status“ ({ title: 420, status: 128, … }).
 * Die passen nicht mehr zur neuen Aufteilung und werden ignoriert: Wer sie hatte, startet mit der Standardansicht.
 * Bewusst ohne „use client“, damit Server und Browser dieselben Konstanten nutzen.
 */
export const TODO_COLUMN_KEYS = ["title", "list", "priority", "due", "assignee", "createdAt"] as const;
export type TodoColumnKey = (typeof TODO_COLUMN_KEYS)[number];

export type TodoColumnPrefs = {
  widths: Partial<Record<TodoColumnKey, number>>;
  order: TodoColumnKey[];
};

export const MIN_COLUMN_PX = 60;
export const MAX_COLUMN_PX = 1200;

const isKey = (k: unknown): k is TodoColumnKey => TODO_COLUMN_KEYS.includes(k as TodoColumnKey);

/** Gespeicherten Wert (neu oder alt) lesen und bereinigen. */
export function parseTodoColumns(raw: unknown): TodoColumnPrefs {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rawWidths =
    obj.widths && typeof obj.widths === "object" && !Array.isArray(obj.widths)
      ? (obj.widths as Record<string, unknown>)
      : {}; // altes Format (Breiten direkt im Objekt): ignorieren
  const widths: TodoColumnPrefs["widths"] = {};
  for (const [k, v] of Object.entries(rawWidths)) {
    // Titel bekommt immer den Rest, Breite dafür wird nicht gebraucht
    if (isKey(k) && k !== "title" && typeof v === "number" && Number.isFinite(v)) {
      widths[k] = Math.round(Math.min(MAX_COLUMN_PX, Math.max(MIN_COLUMN_PX, v)));
    }
  }
  const order = normalizeOrder(Array.isArray(obj.order) ? obj.order : []);
  return { widths, order };
}

/** Reihenfolge vervollständigen: bekannte Spalten aus der Vorgabe zuerst, fehlende in Standardreihenfolge dahinter. */
export function normalizeOrder(order: unknown[]): TodoColumnKey[] {
  const seen = [...new Set(order.filter(isKey))];
  if (seen.length === 0) return [...TODO_COLUMN_KEYS];
  for (const k of TODO_COLUMN_KEYS) if (!seen.includes(k)) seen.push(k);
  return seen;
}

export const isDefaultOrder = (order: TodoColumnKey[]) => order.every((k, i) => k === TODO_COLUMN_KEYS[i]);
