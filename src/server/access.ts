import "server-only";

/**
 * Rechte-Modell: Jeder Eintrag gehört einem Nutzer (ownerId).
 * Der Eigentümer kann ihn mit anderen Nutzern teilen, entweder nur zum
 * Lesen oder zum Bearbeiten. Löschen und Teilen darf nur der Eigentümer.
 * Admins verwalten Konten, sehen aber keine privaten Einträge anderer.
 */
export function canSee(userId: string) {
  return { OR: [{ ownerId: userId }, { shares: { some: { userId } } }] };
}

export function canEdit(userId: string) {
  return { OR: [{ ownerId: userId }, { shares: { some: { userId, canEdit: true } } }] };
}

export function isOwner(userId: string) {
  return { ownerId: userId };
}

export type Permission = "owner" | "edit" | "read";

export function permissionOf(
  item: { ownerId: string; shares: { userId: string; canEdit: boolean }[] },
  userId: string,
): Permission | null {
  if (item.ownerId === userId) return "owner";
  const share = item.shares.find((s) => s.userId === userId);
  if (!share) return null;
  return share.canEdit ? "edit" : "read";
}
