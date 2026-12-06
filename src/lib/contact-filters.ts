/** Eigene Schnellfilter für Kontakte (gespeichert am Nutzer, Feld contactFilters). */
export type ContactFilterParams = { q?: string; ort?: string; firma?: string; ansicht?: string };
export type ContactFilter = { id: string; name: string; params: ContactFilterParams };

const KEYS = ["q", "ort", "firma", "ansicht"] as const;

/** Nur bekannte, kurze Werte übernehmen. */
export function cleanParams(p: Record<string, unknown>): ContactFilterParams {
  const out: ContactFilterParams = {};
  for (const k of KEYS) {
    const v = typeof p[k] === "string" ? (p[k] as string).trim().slice(0, 100) : "";
    if (v && !(k === "ansicht" && v === "alle")) out[k] = v;
  }
  return out;
}

export function parseFilters(v: unknown): ContactFilter[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((f): f is ContactFilter => !!f && typeof f === "object" && typeof f.id === "string" && typeof f.name === "string")
    .map((f) => ({ id: f.id, name: f.name.slice(0, 40), params: cleanParams(f.params ?? {}) }))
    .slice(0, 30);
}

export const filterQuery = (p: ContactFilterParams) => new URLSearchParams(Object.entries(p).filter(([, v]) => !!v) as [string, string][]).toString();
