/** Welche Hilfe-Seite zur aktuellen Adresse gehört. Klein gehalten, die Texte liegen in help-content.ts. */
export type HelpKey =
  | "uebersicht"
  | "kalender"
  | "termin"
  | "terminNeu"
  | "raeume"
  | "meetingProtokolle"
  | "aufgaben"
  | "aufgabe"
  | "kontakte"
  | "kontakt"
  | "kontaktNeu"
  | "team"
  | "dokumente"
  | "dokument"
  | "auswertungen"
  | "einstellungen"
  | "changelog"
  | "suche"
  | "nutzer"
  | "nutzerDetail"
  | "nutzerBereinigen"
  | "aktivitaet"
  | "oeffentlich";

const ROUTES: [RegExp, HelpKey][] = [
  [/^\/$/, "uebersicht"],
  [/^\/kalender\/neu$/, "terminNeu"],
  [/^\/kalender\/raeume$/, "raeume"],
  [/^\/kalender\/protokolle$/, "meetingProtokolle"],
  [/^\/kalender\/[^/]+$/, "termin"],
  [/^\/kalender$/, "kalender"],
  [/^\/aufgaben\/[^/]+$/, "aufgabe"],
  [/^\/aufgaben$/, "aufgaben"],
  [/^\/kontakte\/neu$/, "kontaktNeu"],
  [/^\/kontakte\/team\/[^/]+$/, "team"],
  [/^\/kontakte\/[^/]+$/, "kontakt"],
  [/^\/kontakte$/, "kontakte"],
  [/^\/dokumente\/[^/]+$/, "dokument"],
  [/^\/dokumente$/, "dokumente"],
  [/^\/auswertungen$/, "auswertungen"],
  [/^\/einstellungen$/, "einstellungen"],
  [/^\/changelog$/, "changelog"],
  [/^\/suche$/, "suche"],
  [/^\/admin\/nutzer\/bereinigen$/, "nutzerBereinigen"],
  [/^\/admin\/nutzer\/[^/]+$/, "nutzerDetail"],
  [/^\/admin\/nutzer$/, "nutzer"],
  [/^\/admin\/protokoll$/, "aktivitaet"],
  [/^\/oeffentlich$/, "oeffentlich"],
];

export function helpKeyFor(pathname: string): HelpKey | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return ROUTES.find(([re]) => re.test(path))?.[1] ?? null;
}
