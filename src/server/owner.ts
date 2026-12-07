import "server-only";
import { db } from "@/lib/db";
import { logActivity } from "@/server/activity";

/**
 * Eigentümer-Konto: genau ein Admin, den andere Admins nicht löschen, sperren,
 * herabstufen, ändern oder abmelden können. Nur der Eigentümer selbst übergibt die Rolle.
 * Zusätzlich bleibt immer mindestens ein aktiver Admin übrig.
 * Geprüft wird hier zentral: von den Server-Aktionen der Nutzerverwaltung,
 * der Bereinigung und dem Hook vor den Admin-Endpunkten von Better Auth (/api/auth/admin/*).
 */

export const GUARDED = {
  loeschen: "Löschen",
  sperren: "Sperren",
  rolle: "Rolle ändern",
  rechte: "Rechte ändern",
  passwort: "Passwort zurücksetzen",
  profil: "Profil ändern",
  abmelden: "Sitzungen beenden",
  anmelden_als: "Anmelden als",
} as const;
export type Guarded = keyof typeof GUARDED;

export const OWNER_DENIED = "Das Eigentümer-Konto ist geschützt. Nur der Eigentümer selbst kann es ändern.";
export const LAST_ADMIN_DENIED = "Das ist der letzte aktive Admin. Ernenne zuerst einen weiteren Admin.";

/** Aktionen, nach denen das Konto kein aktiver Admin mehr wäre */
const REMOVES_ADMIN: Guarded[] = ["loeschen", "sperren"];

/**
 * Prüft, ob `actor` die Aktion `kind` am Konto `targetId` ausführen darf.
 * Liefert null (erlaubt) oder den Grund. Verweigerte Versuche landen im Aktivitätsprotokoll.
 * `newRole`: bei Rollenwechsel die neue Rolle (für die Prüfung „letzter Admin“).
 */
export async function protectionError(
  actor: { id: string; name: string } | null,
  targetId: string,
  kind: Guarded,
  newRole?: string,
): Promise<string | null> {
  const target = await db.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, role: true, banned: true, isOwner: true },
  });
  if (!target) return null;

  let reason: string | null = null;
  if (target.isOwner && actor?.id !== target.id) reason = OWNER_DENIED;
  else if (
    target.role === "admin" &&
    !target.banned &&
    (REMOVES_ADMIN.includes(kind) || (kind === "rolle" && newRole !== undefined && newRole !== "admin"))
  ) {
    const others = await db.user.count({ where: { role: "admin", banned: false, id: { not: target.id } } });
    if (others === 0) reason = LAST_ADMIN_DENIED;
  }

  if (reason)
    await logActivity({
      actor,
      action: "verweigert",
      area: "nutzer",
      title: `${target.name}: ${GUARDED[kind]} (${target.isOwner ? "Eigentümer-Konto geschützt" : "letzter Admin"})`,
      targetId: target.id,
    });
  return reason;
}

/** Konten, die aus einer Liste von Löschkandidaten herausfallen (Eigentümer, sofern nicht man selbst). */
export async function ownerIds(): Promise<Set<string>> {
  return new Set((await db.user.findMany({ where: { isOwner: true }, select: { id: true } })).map((u) => u.id));
}

/**
 * Übergibt die Eigentümer-Rolle an ein anderes, nicht gesperrtes Konto. Das neue Konto wird
 * dabei Admin, das bisherige bleibt Admin (und ist danach wie jeder andere Admin änderbar).
 */
export async function transferOwner(fromId: string, toId: string) {
  return db.$transaction(async (tx) => {
    const [from, to] = await Promise.all([
      tx.user.findUnique({ where: { id: fromId }, select: { isOwner: true } }),
      tx.user.findUnique({ where: { id: toId }, select: { id: true, name: true, banned: true, role: true } }),
    ]);
    if (!from?.isOwner) throw new Error("Nur der Eigentümer kann die Rolle übergeben.");
    if (!to || to.id === fromId || to.banned) throw new Error("Dieses Konto kann die Rolle nicht übernehmen.");
    // Erst abgeben, dann vergeben (Teilindex erlaubt nur einen Eigentümer)
    await tx.user.update({ where: { id: fromId }, data: { isOwner: false } });
    await tx.user.update({
      where: { id: toId },
      data: { isOwner: true, role: "admin", customPermissions: false, permissions: [] },
    });
    return to;
  });
}
