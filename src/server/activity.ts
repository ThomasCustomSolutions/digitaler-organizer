import "server-only";
import { db } from "@/lib/db";

export const AREAS = {
  kalender: "Kalender",
  aufgaben: "Aufgaben",
  kontakte: "Kontakte",
  dokumente: "Dokumente",
  nutzer: "Nutzerverwaltung",
  konto: "Anmeldung und Konto",
} as const;
export type Area = keyof typeof AREAS;

export const ACTIONS = {
  angelegt: "angelegt",
  geaendert: "geändert",
  geloescht: "gelöscht",
  status: "Status geändert",
  freigegeben: "Freigaben geändert",
  hochgeladen: "hochgeladen",
  neue_version: "neue Version hochgeladen",
  version_wiederhergestellt: "Version wiederhergestellt",
  heruntergeladen: "als ZIP heruntergeladen",
  anmeldung: "angemeldet",
  anmeldung_fehlgeschlagen: "Anmeldung fehlgeschlagen",
  abgemeldet: "abgemeldet",
  passwort: "Passwort geändert",
  passwort_anfrage: "Passwort angefragt",
  rolle: "Rolle geändert",
  rechte: "Rechte geändert",
  gesperrt: "gesperrt",
  entsperrt: "entsperrt",
  demo: "Demodaten eingefügt",
  importiert: "importiert",
  exportiert: "exportiert",
  api_schluessel: "API-Schlüssel angelegt",
  api_widerrufen: "API-Schlüssel widerrufen",
  bereinigt: "Konten samt Spuren entfernt",
  protokoll_bereinigt: "Protokolleinträge gelöscht",
  verweigert: "Aktion verweigert",
  eigentuemer: "Eigentümer-Rolle übergeben",
} as const;
export type Action = keyof typeof ACTIONS;

/** Aufbewahrung: ältere Einträge werden beim Öffnen des Protokolls gelöscht. */
export const RETENTION_DAYS = 180;

/**
 * Schreibt einen Eintrag ins Aktivitätsprotokoll. Fehler werden nur geloggt,
 * damit das Protokoll nie die eigentliche Aktion verhindert.
 */
export async function logActivity(entry: {
  actor: { id: string; name: string } | null;
  actorName?: string;
  action: Action;
  area: Area;
  title: string;
  targetId?: string | null;
}) {
  try {
    await db.activityLog.create({
      data: {
        userId: entry.actor?.id ?? null,
        actorName: entry.actorName ?? entry.actor?.name ?? "Unbekannt",
        action: entry.action,
        area: entry.area,
        title: entry.title.slice(0, 300),
        targetId: entry.targetId ?? null,
      },
    });
    // Nutzerverwaltung zeigt "zuletzt aktiv" auch nach dem Abmelden (Sitzungen werden dabei gelöscht)
    if (entry.actor && (entry.action === "anmeldung" || entry.action === "abgemeldet"))
      await db.user.update({ where: { id: entry.actor.id }, data: { lastSeenAt: new Date() } });
  } catch (e) {
    console.warn("[protokoll] Eintrag fehlgeschlagen:", (e as Error).message);
  }
}
