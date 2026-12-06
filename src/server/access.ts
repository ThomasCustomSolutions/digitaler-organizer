import "server-only";
import type { Module, Perm } from "@/lib/permissions";

/**
 * Rechte-Modell: Jeder Eintrag gehört einem Nutzer (ownerId) und kann für andere
 * zum Lesen oder Bearbeiten freigegeben werden. Darüber liegen die Einzelrechte
 * (src/lib/permissions.ts):
 * - <bereich>.sehen:   eigene und freigegebene Einträge sehen
 * - <bereich>.anlegen: anlegen, eigene löschen, freigegebene (Bearbeiten) ändern
 * - <bereich>.alle:    Einträge aller Nutzer sehen, bearbeiten und löschen
 * Öffentliche Termine sieht jeder, auch ohne Anmeldung.
 */
type Actor = { id: string; perms: Set<Perm> };

/** Bedingung, die nie zutrifft (kein Recht). */
const NONE = { id: "__kein_zugriff__" };

const has = (a: Actor, m: Module, level: "sehen" | "anlegen" | "alle") => a.perms.has(`${m}.${level}` as Perm);

export function canSee(a: Actor, m: Module) {
  if (has(a, m, "alle")) return {};
  if (!has(a, m, "sehen")) return NONE;
  return { OR: [{ ownerId: a.id }, { shares: { some: { userId: a.id } } }] };
}

/**
 * Dokumente lesen: eigene/freigegebene (siehe canSee), zentrale Vorlagen und die
 * Ablage „Für alle“. Vorlagen und „Für alle“ sieht jeder, der Dokumente sehen darf.
 */
export function canSeeDocument(a: Actor) {
  if (!has(a, "dokumente", "sehen")) return NONE;
  if (has(a, "dokumente", "alle")) return {};
  return { OR: [{ ownerId: a.id }, { shares: { some: { userId: a.id } } }, { isTemplate: true }, { forAll: true }] };
}

/** Termine: öffentliche Termine sind immer sichtbar. */
export function canSeeEvent(a: Actor) {
  if (has(a, "kalender", "alle")) return {};
  if (!has(a, "kalender", "sehen")) return { isPublic: true };
  return { OR: [{ ownerId: a.id }, { shares: { some: { userId: a.id } } }, { isPublic: true }] };
}

export function canEdit(a: Actor, m: Module) {
  if (has(a, m, "alle")) return {};
  if (!has(a, m, "anlegen")) return NONE;
  return { OR: [{ ownerId: a.id }, { shares: { some: { userId: a.id, canEdit: true } } }] };
}

export function canDelete(a: Actor, m: Module) {
  if (has(a, m, "alle")) return {};
  if (!has(a, m, "anlegen")) return NONE;
  return { ownerId: a.id };
}

/** Prisma-Bedingung für "Nutzer mit dieser id darf die Liste sehen" (für Zuständige). */
export function listVisibleTo(userId: string) {
  return { OR: [{ ownerId: userId }, { shares: { some: { userId } } }] };
}

/**
 * owner  = darf bearbeiten, löschen und (mit Recht "teilen") freigeben
 * edit   = darf bearbeiten
 * read   = nur lesen
 */
export type Permission = "owner" | "edit" | "read";

export function permissionOf(
  item: { ownerId: string; shares: { userId: string; canEdit: boolean }[] },
  a: Actor,
  m: Module,
): Permission {
  if (has(a, m, "alle")) return "owner";
  if (!has(a, m, "anlegen")) return "read";
  if (item.ownerId === a.id) return "owner";
  return item.shares.some((s) => s.userId === a.id && s.canEdit) ? "edit" : "read";
}

/** Darf der Nutzer die Freigaben dieses Eintrags ändern? */
export function canShare(item: { ownerId: string }, a: Actor, m: Module) {
  return a.perms.has("teilen") && (item.ownerId === a.id ? has(a, m, "anlegen") : has(a, m, "alle"));
}
