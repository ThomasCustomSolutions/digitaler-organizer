import "server-only";
import { db } from "@/lib/db";

export type UserOption = { id: string; name: string; email: string };

/** Alle aktiven Nutzer außer dem angegebenen, z. B. für den Teilen-Dialog. */
export async function listOtherUsers(exceptUserId: string): Promise<UserOption[]> {
  return db.user.findMany({
    where: { id: { not: exceptUserId }, banned: false },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
}
