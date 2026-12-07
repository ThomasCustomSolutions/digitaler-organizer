import { format, formatDistanceStrict, isToday, isTomorrow, isYesterday } from "date-fns";
import { de as deDates, enGB as enDates } from "date-fns/locale";
import { en } from "./en";

/**
 * Zweisprachige Oberfläche (Deutsch/Englisch). Der deutsche Text ist zugleich der
 * Schlüssel: tr("Neuer Termin") liefert auf Englisch "New event". Fehlt eine
 * Übersetzung, bleibt der deutsche Text stehen. Platzhalter: tr("{n} Treffer", { n: 3 }).
 * Kontext: tr("Termine|Anzahl") ist auf Deutsch „Termine“, im Englischen eigens übersetzt.
 * Nutzerdaten (Titel, Namen, Notizen …) werden nie übersetzt.
 */
export const LOCALES = [
  { value: "de", label: "Deutsch", short: "DE" },
  { value: "en", label: "English", short: "EN" },
] as const;
export type Locale = (typeof LOCALES)[number]["value"];
export const LOCALE_COOKIE = "lang";

export function parseLocale(v: string | null | undefined): Locale {
  return v === "en" ? "en" : "de";
}

type Vars = Record<string, string | number | null | undefined>;

export type Tr = ((key: string, vars?: Vars) => string) & {
  locale: Locale;
  /** Datum formatieren (date-fns-Muster, auf Englisch passend umgestellt) */
  fmt: (d: Date, pattern: string) => string;
  relativeDay: (d: Date) => string;
  fromNow: (d: Date, now?: Date) => string;
  /** Zahl im Format der Sprache (1.234,5 bzw. 1,234.5) */
  num: (n: number, digits?: number) => string;
  bytes: (n: number) => string;
  /** Sprachkürzel für Intl/localeCompare */
  intl: string;
};

/**
 * Deutsche date-fns-Muster ins englische Format (US-Reihenfolge Monat vor Tag mit
 * Ordinalzahl, 24 h): „EEEE, d. MMMM yyyy“ → „Sunday, December 7th, 2026“,
 * „d. MMM“ → „Dec 7th“, „d.M.yyyy“ → „12/7/2026“.
 */
export function enPattern(p: string) {
  return p
    .replace(/ ?'Uhr'/, "")
    .replace("'um'", "'at'")
    .replace(/d\.M\.(y+)?/g, (_, y) => (y ? `M/d/${y}` : "M/d"))
    .replace(/d\. ?(M{3,4})(?: (y+))?/g, (_, m, y) => (y ? `${m} do, ${y}` : `${m} do`))
    .replace(/d\.(?!\w)/g, "do")
    .trim();
}

const cache = new Map<Locale, Tr>();

export function makeT(locale: Locale): Tr {
  const hit = cache.get(locale);
  if (hit) return hit;
  const dict: Record<string, string> = locale === "en" ? en : {};
  const dateLocale = locale === "en" ? enDates : deDates;
  const intl = locale === "en" ? "en-GB" : "de-DE";
  const tr = ((key: string, vars?: Vars) => {
    // „Text|Kontext“: gleicher deutscher Text, im Englischen anders (z. B. klein geschrieben im Satz)
    let s = dict[key] ?? key.split("|")[0];
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m));
    return s;
  }) as Tr;
  tr.locale = locale;
  tr.intl = intl;
  tr.fmt = (d, pattern) =>
    format(d, locale === "en" ? enPattern(pattern) : pattern, {
      locale: dateLocale,
    });
  tr.relativeDay = (d) => {
    if (isToday(d)) return tr("Heute");
    if (isTomorrow(d)) return tr("Morgen");
    if (isYesterday(d)) return tr("Gestern");
    return tr.fmt(d, "EEE, d. MMM");
  };
  tr.fromNow = (d, now = new Date()) => {
    const diff = d.getTime() - now.getTime();
    if (Math.abs(diff) < 60_000) return diff > 0 ? tr("gleich") : tr("gerade eben");
    const minutes = Math.abs(diff) < 3_600_000;
    return formatDistanceStrict(d, now, {
      locale: dateLocale,
      addSuffix: true,
      ...(minutes ? { unit: "minute" as const, roundingMethod: diff > 0 ? ("ceil" as const) : ("floor" as const) } : {}),
    });
  };
  tr.num = (n, digits) =>
    n.toLocaleString(intl, digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits });
  tr.bytes = (b) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${tr.num(Math.round(b / 1024))} KB`;
    return `${tr.num(b / 1024 / 1024, 1)} MB`;
  };
  cache.set(locale, tr);
  return tr;
}
