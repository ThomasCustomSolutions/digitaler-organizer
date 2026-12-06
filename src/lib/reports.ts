/**
 * Auswertungs-Baukasten (Seite /auswertungen?ansicht=eigene).
 *
 * Eine Auswertung ist eine Zusammenstellung aus Bausteinen: Was (Quelle), für wen,
 * Zeitraum, Filter, Gruppierung und Darstellung. Alles steht als Parameter in der
 * Adresse (Lesezeichen möglich) und kann unter einem Namen am Nutzer gespeichert
 * werden (User.savedReports). Gespeichert werden nur die Einstellungen, das Ergebnis
 * wird bei jedem Öffnen frisch berechnet (src/server/reports.ts).
 */

export const SOURCES = [
  { key: "aufgaben", label: "Aufgaben", perm: "aufgaben.sehen" },
  { key: "termine", label: "Termine", perm: "kalender.sehen" },
  { key: "kontakte", label: "Kontakte", perm: "kontakte.sehen" },
  { key: "dokumente", label: "Dokumente", perm: "dokumente.sehen" },
] as const;
export type Source = (typeof SOURCES)[number]["key"];

export const TIME_RANGES = [
  { key: "7", label: "Letzte 7 Tage" },
  { key: "30", label: "Letzte 30 Tage" },
  { key: "90", label: "Letzte 90 Tage" },
  { key: "365", label: "Letztes Jahr" },
  { key: "n7", label: "Nächste 7 Tage" },
  { key: "n30", label: "Nächste 30 Tage" },
  { key: "alle", label: "Gesamter Zeitraum" },
  { key: "eigen", label: "Eigener Zeitraum …" },
] as const;
export type TimeRange = (typeof TIME_RANGES)[number]["key"];

/** Worauf sich der Zeitraum bezieht. Nur bei Aufgaben wählbar, sonst fest. */
export const TASK_DATES = [
  { key: "angelegt", label: "Angelegt" },
  { key: "faellig", label: "Fällig" },
  { key: "erledigt", label: "Erledigt" },
] as const;
export type TaskDate = (typeof TASK_DATES)[number]["key"];
export const FIXED_DATE_LABEL: Record<Exclude<Source, "aufgaben">, string> = {
  termine: "Beginn",
  kontakte: "Angelegt",
  dokumente: "Hochgeladen",
};

/** title = Form im Satz „Aufgaben nach …“ (sonst label) */
export const GROUPINGS: Record<Source, { key: string; label: string; title?: string }[]> = {
  aufgaben: [
    { key: "status", label: "Status" },
    { key: "prioritaet", label: "Priorität" },
    { key: "person", label: "Zuständige Person", title: "zuständiger Person" },
    { key: "liste", label: "Liste" },
    { key: "faelligkeit", label: "Fälligkeit" },
    { key: "ersteller", label: "Angelegt von", title: "Ersteller" },
    { key: "tag", label: "Tag" },
    { key: "woche", label: "Woche" },
    { key: "monat", label: "Monat" },
    { key: "keine", label: "Nicht gruppieren" },
  ],
  termine: [
    { key: "kategorie", label: "Kategorie" },
    { key: "raum", label: "Raum" },
    { key: "wochentag", label: "Wochentag" },
    { key: "uhrzeit", label: "Tageszeit" },
    { key: "organisator", label: "Organisator" },
    { key: "tag", label: "Tag" },
    { key: "woche", label: "Woche" },
    { key: "monat", label: "Monat" },
    { key: "keine", label: "Nicht gruppieren" },
  ],
  kontakte: [
    { key: "ort", label: "Ort" },
    { key: "firma", label: "Firma" },
    { key: "favorit", label: "Favorit" },
    { key: "besitzer", label: "Angelegt von", title: "Ersteller" },
    { key: "monat", label: "Monat" },
    { key: "keine", label: "Nicht gruppieren" },
  ],
  dokumente: [
    { key: "typ", label: "Dateityp" },
    { key: "ordner", label: "Ordner" },
    { key: "besitzer", label: "Hochgeladen von", title: "Person" },
    { key: "monat", label: "Monat" },
    { key: "keine", label: "Nicht gruppieren" },
  ],
};
/** Gruppierungen mit Zeitachse (Linie sinnvoll, Reihenfolge chronologisch) */
export const TIME_GROUPS = ["tag", "woche", "monat"];

export const DISPLAYS = [
  { key: "tabelle", label: "Tabelle" },
  { key: "balken", label: "Balken" },
  { key: "torte", label: "Torte" },
  { key: "linie", label: "Linie" },
] as const;
export type Display = (typeof DISPLAYS)[number]["key"];

export const TASK_STATUS = [
  { key: "offen", db: "OFFEN", label: "Offen" },
  { key: "inarbeit", db: "IN_ARBEIT", label: "In Arbeit" },
  { key: "erledigt", db: "ERLEDIGT", label: "Erledigt" },
] as const;
export const TASK_PRIORITY = [
  { key: "hoch", db: "HOCH", label: "Hoch" },
  { key: "mittel", db: "MITTEL", label: "Mittel" },
  { key: "niedrig", db: "NIEDRIG", label: "Niedrig" },
] as const;
export const EVENT_ROLES = [
  { key: "meine", label: "Meine" },
  { key: "teilnehmer", label: "Teilnehmer" },
  { key: "oeffentlich", label: "Öffentlich" },
] as const;

/** Einstellungen einer Auswertung (so auch in der Adresse und gespeichert) */
export type ReportParams = {
  /** Quelle */
  q: Source;
  /** ich | alle | Nutzer-ID */
  wer: string;
  zeit: TimeRange;
  von?: string;
  bis?: string;
  /** nur Aufgaben: angelegt | faellig | erledigt */
  bezug?: TaskDate;
  /** Aufgaben: Status (Komma-Liste) */
  status?: string;
  /** Aufgaben: Priorität (Komma-Liste) */
  prio?: string;
  /** Aufgaben: Listen-ID */
  liste?: string;
  /** Aufgaben: nur überfällige ("1") */
  ueber?: string;
  /** Termine (wer=ich): meine, teilnehmer, oeffentlich (Komma-Liste) */
  rolle?: string;
  /** Termine: Kategorie oder "ohne" */
  kat?: string;
  /** Termine: Raum-ID */
  raum?: string;
  /** Dokumente: anzahl | groesse */
  wert?: string;
  nach: string;
  als: Display;
};
export type SavedReport = { id: string; name: string; params: ReportParams };

export const DEFAULT_PARAMS: ReportParams = { q: "aufgaben", wer: "ich", zeit: "30", bezug: "angelegt", nach: "status", als: "balken" };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const idLike = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,40}$/.test(v);
const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
/** Komma-Liste auf bekannte Schlüssel beschränken (Reihenfolge der Vorgabe) */
function keys(v: unknown, allowed: readonly { key: string }[]) {
  const s = typeof v === "string" ? v.split(",") : [];
  const out = allowed.map((a) => a.key).filter((k) => s.includes(k));
  return out.length && out.length < allowed.length ? out.join(",") : undefined;
}

/** Adressparameter prüfen; Unbekanntes fällt auf Standardwerte zurück. */
export function parseReport(raw: Record<string, unknown>): ReportParams {
  const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, first(v)]));
  const q = (SOURCES.find((s) => s.key === r.q)?.key ?? DEFAULT_PARAMS.q) as Source;
  const zeit = (TIME_RANGES.find((t) => t.key === r.zeit)?.key ?? "30") as TimeRange;
  const groups = GROUPINGS[q];
  const nach = groups.some((g) => g.key === r.nach) ? (r.nach as string) : groups[0].key;
  const als = (DISPLAYS.find((d) => d.key === r.als)?.key ?? (TIME_GROUPS.includes(nach) ? "linie" : "balken")) as Display;
  const p: ReportParams = {
    q,
    wer: r.wer === "alle" || r.wer === "ich" ? r.wer : idLike(r.wer) ? r.wer : "ich",
    zeit,
    nach,
    als,
  };
  if (zeit === "eigen") {
    let von = isDay(r.von) ? r.von : undefined;
    let bis = isDay(r.bis) ? r.bis : undefined;
    if (von && bis && von > bis) [von, bis] = [bis, von];
    if (von) p.von = von;
    if (bis) p.bis = bis;
  }
  if (q === "aufgaben") {
    p.bezug = (TASK_DATES.find((d) => d.key === r.bezug)?.key ?? "angelegt") as TaskDate;
    p.status = keys(r.status, TASK_STATUS);
    p.prio = keys(r.prio, TASK_PRIORITY);
    if (idLike(r.liste)) p.liste = r.liste;
    if (r.ueber === "1") p.ueber = "1";
  }
  if (q === "termine") {
    if (p.wer === "ich") {
      const s = typeof r.rolle === "string" ? r.rolle.split(",") : [];
      const on = EVENT_ROLES.map((x) => x.key).filter((k) => s.includes(k));
      p.rolle = on.length ? on.join(",") : "meine,teilnehmer";
    }
    if (typeof r.kat === "string" && /^[a-z_]{1,20}$/.test(r.kat)) p.kat = r.kat;
    if (idLike(r.raum)) p.raum = r.raum;
  }
  if (q === "dokumente" && r.wert === "groesse") p.wert = "groesse";
  // Leere Felder entfernen, damit Adressen und Vergleiche stabil sind
  for (const k of Object.keys(p) as (keyof ReportParams)[]) if (p[k] === undefined) delete p[k];
  return p;
}

/** Adresse einer Auswertung (ohne leere Werte); b = gespeicherte Auswertung */
export function reportHref(p: ReportParams, savedId?: string) {
  const sp = new URLSearchParams({ ansicht: "eigene" });
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "") sp.set(k, String(v));
  if (savedId) sp.set("b", savedId);
  return `/auswertungen?${sp.toString()}`;
}

export const sameReport = (a: ReportParams, b: ReportParams) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Gespeicherte Auswertungen aus der Datenbank (Json) lesen */
export function parseSavedReports(v: unknown): SavedReport[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is { id: string; name: string; params: Record<string, unknown> } =>
      !!x && typeof x === "object" && typeof x.id === "string" && typeof x.name === "string" && !!x.params && typeof x.params === "object",
    )
    .map((x) => ({ id: x.id, name: x.name, params: parseReport(x.params) }));
}

export const MAX_SAVED_REPORTS = 30;

/** Ergebnis einer Auswertung (vom Server berechnet, im Browser dargestellt und exportiert) */
export type ReportRow = { key: string; label: string; value: number; hint?: string; /** kurze Achsenbeschriftung (Zeitachse) */ short?: string };
export type ReportResult = {
  /** Überschrift, z. B. „Aufgaben nach Status“ */
  title: string;
  /** Kurzbeschreibung der Einstellungen (Zeitraum, Person, Filter) */
  subtitle: string;
  /** Spaltenkopf der Gruppen, z. B. „Status“ */
  groupLabel: string;
  valueLabel: string;
  unit: "count" | "bytes";
  rows: ReportRow[];
  total: number;
  /** Zeitachse (chronologisch) */
  time: boolean;
  /** Hinweise, z. B. bei Mehrfach-Zuständigen */
  notes: string[];
};
