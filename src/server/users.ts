import "server-only";
import { db } from "@/lib/db";
import { loginLabel } from "@/lib/login-name";

export type UserOption = { id: string; name: string; email: string };

/** Alle aktiven Nutzer außer dem angegebenen, z. B. für den Teilen-Dialog. */
export async function listOtherUsers(exceptUserId: string): Promise<UserOption[]> {
  const users = await db.user.findMany({
    where: { id: { not: exceptUserId }, banned: false },
    select: { id: true, name: true, email: true, username: true },
    orderBy: { name: "asc" },
  });
  return users.map((u) => ({ id: u.id, name: u.name, email: loginLabel(u) }));
}
