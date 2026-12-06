/**
 * Termin-Kategorien mit fester Farbe. Die Klassen stehen ausgeschrieben hier,
 * damit Tailwind sie findet. Ohne Kategorie gilt die Akzentfarbe.
 */
export const CATEGORIES = [
  { value: "online", label: "Online", dot: "bg-blue-500", chip: "border-l-[3px] border-blue-500 bg-blue-500/15 text-text" },
  { value: "kunde", label: "Kunde", dot: "bg-amber-500", chip: "border-l-[3px] border-amber-500 bg-amber-500/15 text-text" },
  { value: "praesenz", label: "Präsenz", dot: "bg-red-500", chip: "border-l-[3px] border-red-500 bg-red-500/15 text-text" },
  { value: "urlaub", label: "Urlaub", dot: "bg-slate-400", chip: "border-l-[3px] border-slate-400 bg-slate-400/15 text-text" },
  { value: "privat", label: "Privat", dot: "bg-emerald-500", chip: "border-l-[3px] border-emerald-500 bg-emerald-500/15 text-text" },
] as const;

export type CategoryValue = (typeof CATEGORIES)[number]["value"];

/** Frühere Kategorien (bis 1.18) und ihre Entsprechung, z. B. für alte Importdateien. */
const LEGACY: Record<string, CategoryValue> = { vor_ort: "praesenz", intern: "praesenz", frei: "urlaub" };

export const isCategory = (v: unknown): v is CategoryValue => CATEGORIES.some((c) => c.value === v);

/** Kategorie prüfen und alte Werte umschreiben; Unbekanntes wird zu null. */
export const normalizeCategory = (v: unknown): CategoryValue | null =>
  isCategory(v) ? v : typeof v === "string" && v in LEGACY ? LEGACY[v] : null;

export const categoryOf = (v: string | null | undefined) => {
  const c = normalizeCategory(v);
  return CATEGORIES.find((x) => x.value === c) ?? null;
};

/** Farbe für einen Termin-Chip im Kalender. */
export const chipClass = (v: string | null | undefined) => categoryOf(v)?.chip ?? "bg-accent-soft text-accent";
export const dotClass = (v: string | null | undefined) => categoryOf(v)?.dot ?? "bg-accent";
