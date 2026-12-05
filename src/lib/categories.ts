/**
 * Termin-Kategorien mit fester Farbe. Die Klassen stehen ausgeschrieben hier,
 * damit Tailwind sie findet. Ohne Kategorie gilt die Akzentfarbe.
 */
export const CATEGORIES = [
  { value: "online", label: "Online", dot: "bg-blue-500", chip: "border-l-[3px] border-blue-500 bg-blue-500/15 text-text" },
  { value: "vor_ort", label: "Vor Ort", dot: "bg-red-500", chip: "border-l-[3px] border-red-500 bg-red-500/15 text-text" },
  { value: "intern", label: "Intern", dot: "bg-violet-500", chip: "border-l-[3px] border-violet-500 bg-violet-500/15 text-text" },
  { value: "kunde", label: "Kunde", dot: "bg-amber-500", chip: "border-l-[3px] border-amber-500 bg-amber-500/15 text-text" },
  { value: "privat", label: "Privat", dot: "bg-emerald-500", chip: "border-l-[3px] border-emerald-500 bg-emerald-500/15 text-text" },
  { value: "frei", label: "Urlaub / frei", dot: "bg-slate-400", chip: "border-l-[3px] border-slate-400 bg-slate-400/15 text-text" },
] as const;

export type CategoryValue = (typeof CATEGORIES)[number]["value"];

export const isCategory = (v: unknown): v is CategoryValue => CATEGORIES.some((c) => c.value === v);

export const categoryOf = (v: string | null | undefined) => CATEGORIES.find((c) => c.value === v) ?? null;

/** Farbe für einen Termin-Chip im Kalender. */
export const chipClass = (v: string | null | undefined) => categoryOf(v)?.chip ?? "bg-accent-soft text-accent";
export const dotClass = (v: string | null | undefined) => categoryOf(v)?.dot ?? "bg-accent";
