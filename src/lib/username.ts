/**
 * Benutzername-Vorschlag aus Vor- und Nachname: „Max Mustermann“ → „maxmustermann“.
 * Umlaute werden ausgeschrieben (ä → ae, ß → ss), andere Akzente entfernt,
 * alles außer a-z und 0-9 fällt weg. Liefert "" wenn weniger als 3 Zeichen übrig bleiben.
 */
export function suggestUsername(firstName: string, lastName: string): string {
  const base = `${firstName}${lastName}`
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 30);
  return base.length >= 3 ? base : "";
}

/** Hängt 2, 3, … an, bis der Name frei ist (höchstens 30 Zeichen). */
export async function freeUsername(wanted: string, taken: (name: string) => Promise<boolean>): Promise<string> {
  if (!(await taken(wanted))) return wanted;
  for (let n = 2; n < 1000; n++) {
    const suffix = String(n);
    const candidate = wanted.slice(0, 30 - suffix.length) + suffix;
    if (!(await taken(candidate))) return candidate;
  }
  throw new Error("Kein freier Benutzername gefunden.");
}
