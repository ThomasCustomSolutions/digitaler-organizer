/**
 * Rücksprung-Ziel aus ?zurueck= (nur interne Pfade), sonst der Standard.
 * So führt „Zurück“ z. B. vom Kontakt wieder zum Termin, aus dem er geöffnet wurde.
 */
export function backFrom(v: unknown, fallback: string) {
  return typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback;
}
