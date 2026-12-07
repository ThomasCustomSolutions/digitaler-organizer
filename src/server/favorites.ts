import "server-only";
import { db } from "@/lib/db";

/**
 * Kontakt-Favoriten sind persönlich: Jeder Nutzer markiert seine eigenen (Tabelle ContactFavorite).
 * Früher war „Favorit“ ein Merkmal am Kontakt selbst, dadurch sah z. B. ein Admin die Favoriten anderer.
 */

/** Prisma-include: nur die Favoriten-Markierung dieses Nutzers mitladen. */
export const favoriteInclude = (userId: string) => ({ favoritedBy: { where: { userId }, select: { userId: true } } });

/** Prisma-where: nur Kontakte, die dieser Nutzer als Favorit markiert hat. */
export const isFavoriteOf = (userId: string) => ({ favoritedBy: { some: { userId } } });

export const isFavorite = (c: { favoritedBy?: { userId: string }[] }) => (c.favoritedBy?.length ?? 0) > 0;

export async function setContactFavorite(userId: string, contactId: string, on: boolean) {
  if (on) {
    await db.contactFavorite.upsert({
      where: { contactId_userId: { contactId, userId } },
      create: { contactId, userId },
      update: {},
    });
  } else {
    await db.contactFavorite.deleteMany({ where: { contactId, userId } });
  }
}
