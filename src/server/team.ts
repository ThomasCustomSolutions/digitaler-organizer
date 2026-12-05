import "server-only";
import { db } from "@/lib/db";
import { hasRealEmail } from "@/lib/login-name";
import { isPrivateCapable, type PrivateCapable } from "@/lib/person";

/** Ein Nutzer der App als Kontakt. Private Felder sind für andere (außer Admins) schon entfernt (null). */
export type TeamMember = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  username: string | null;
  email: string | null;
  company: string | null;
  position: string | null;
  phone: string | null;
  mobile: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  birthday: Date | null;
  role: string;
  /** Felder, die der Nutzer als privat markiert hat (nur für ihn selbst und Admins befüllt) */
  privateFields: PrivateCapable[];
};

const select = {
  id: true,
  name: true,
  firstName: true,
  lastName: true,
  username: true,
  email: true,
  company: true,
  position: true,
  phone: true,
  mobile: true,
  street: true,
  postalCode: true,
  city: true,
  birthday: true,
  role: true,
  privateFields: true,
} as const;

type Viewer = { id: string; role: string };
type Raw = Omit<TeamMember, "privateFields"> & { email: string; privateFields: string[] };

/**
 * Sichtbare Felder für den Betrachter: Nutzer selbst und Admins sehen alles,
 * alle anderen nur die Felder, die nicht als privat markiert sind.
 */
export function visibleTo(viewer: Viewer, u: Raw): TeamMember {
  const priv = u.privateFields.filter(isPrivateCapable);
  const all = viewer.id === u.id || viewer.role === "admin";
  const m: TeamMember = { ...u, email: hasRealEmail(u.email) ? u.email : null, privateFields: all ? priv : [] };
  if (!all) for (const f of priv) m[f] = null;
  return m;
}

/** Durchsuchbare Felder (nur die, die der Betrachter sieht) */
const SEARCH: (keyof TeamMember)[] = ["name", "firstName", "lastName", "username", "email", "company", "position", "phone", "mobile", "street", "postalCode", "city"];

/** Alle aktiven Nutzer der App als Kontakte. Jedes Suchwort muss in einem sichtbaren Feld vorkommen. */
export async function searchTeam(viewer: Viewer, terms: string[]): Promise<TeamMember[]> {
  // Wenige Nutzer (< 50): laden und hier filtern, damit private Felder nie durchsucht werden
  const users = await db.user.findMany({ where: { banned: false }, select, orderBy: [{ name: "asc" }] });
  const lower = terms.map((t) => t.toLowerCase());
  return users
    .map((u) => visibleTo(viewer, u))
    .filter((m) => lower.every((t) => SEARCH.some((f) => String(m[f] ?? "").toLowerCase().includes(t))));
}

export async function getTeamMember(viewer: Viewer, id: string) {
  const u = await db.user.findFirst({ where: { id, banned: false }, select });
  return u && visibleTo(viewer, u);
}
