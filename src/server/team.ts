import "server-only";
import { db } from "@/lib/db";
import { hasRealEmail, PLACEHOLDER_DOMAIN } from "@/lib/login-name";

export type TeamMember = {
  id: string;
  name: string;
  email: string | null;
  position: string | null;
  phone: string | null;
  mobile: string | null;
};

const select = { id: true, name: true, email: true, position: true, phone: true, mobile: true } as const;

const toMember = (u: { email: string } & Omit<TeamMember, "email">): TeamMember => ({
  ...u,
  email: hasRealEmail(u.email) ? u.email : null,
});

/** Alle aktiven Nutzer der App als Kontakte. Jedes Suchwort muss in einem Feld vorkommen. */
export async function searchTeam(terms: string[]): Promise<TeamMember[]> {
  const fields = ["name", "position", "phone", "mobile", "username"] as const;
  const users = await db.user.findMany({
    where: {
      banned: false,
      AND: terms.map((t) => ({
        OR: [
          ...fields.map((f) => ({ [f]: { contains: t, mode: "insensitive" as const } })),
          // E-Mail nur durchsuchen, wenn es eine echte ist
          { AND: [{ email: { contains: t, mode: "insensitive" as const } }, { NOT: { email: { endsWith: `@${PLACEHOLDER_DOMAIN}` } } }] },
        ],
      })),
    },
    select,
    orderBy: { name: "asc" },
  });
  return users.map(toMember);
}

export async function getTeamMember(id: string) {
  const u = await db.user.findFirst({ where: { id, banned: false }, select: { ...select, role: true } });
  return u && { ...toMember(u), role: u.role };
}
