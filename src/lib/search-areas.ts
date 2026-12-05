/** Bereiche mit eigener Suche. Kontakte und Dokumente filtern direkt auf ihrer Seite. */
export const SEARCH_AREAS = {
  kalender: "Kalender",
  aufgaben: "Aufgaben",
  kontakte: "Kontakte",
  dokumente: "Dokumente",
} as const;
export type SearchArea = keyof typeof SEARCH_AREAS;

export function areaOf(pathname: string): SearchArea | null {
  const first = pathname.split("/")[1] as SearchArea;
  return first in SEARCH_AREAS ? first : null;
}

