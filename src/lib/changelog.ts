import data from "../../CHANGELOG.json";
import type { Locale } from "@/lib/i18n";

type Text = { de: string; en: string };
export type ChangelogVersion = { version: string; date: string; title: Text; items: Text[] };

/** Alle Versionen, neueste zuerst. Gepflegt in CHANGELOG.json im Hauptordner. */
export const changelog = data.versions as ChangelogVersion[];
/** Aktuelle App-Version = oberster Eintrag (entspricht package.json). */
export const APP_VERSION = changelog[0].version;

export const pick = (t: Text, locale: Locale) => (locale === "en" && t.en && t.en !== "TODO" ? t.en : t.de);

/** Vergleicht Versionsnummern wie 1.10.0 und 1.9.0 richtig. */
export function newerThan(a: string, b: string) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}
