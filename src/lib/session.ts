import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { effectivePermissions, type Perm } from "@/lib/permissions";
import { loginLabel } from "@/lib/login-name";
import { firstNameOf } from "@/lib/person";

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export type Actor = {
  id: string;
  name: string;
  /** Vorname für Begrüßungen (fällt auf das erste Wort des Namens zurück) */
  firstName: string;
  email: string;
  username: string | null;
  /** E-Mail oder, bei Konten ohne E-Mail, der Benutzername */
  loginName: string;
  role: string;
  /** Eigentümer-Konto (geschützt vor anderen Admins, siehe src/server/owner.ts) */
  isOwner: boolean;
  perms: Set<Perm>;
  /** Einmal-Passwort vom Admin: erst ein eigenes Passwort wählen */
  mustChangePassword: boolean;
};

/** Angemeldeter Nutzer mit seinen aktuellen Rechten (frisch aus der Datenbank) oder null. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const session = await getSession();
  if (!session) return null;
  const u = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      firstName: true,
      email: true,
      username: true,
      role: true,
      isOwner: true,
      permissions: true,
      customPermissions: true,
      mustChangePassword: true,
    },
  });
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    firstName: firstNameOf(u),
    email: u.email,
    username: u.username,
    loginName: loginLabel(u),
    role: u.role,
    isOwner: u.isOwner,
    perms: effectivePermissions(u),
    mustChangePassword: u.mustChangePassword,
  };
});

/** Liefert den angemeldeten Nutzer oder leitet zur Anmeldung um. */
export async function requireUser() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.mustChangePassword) redirect("/passwort-aendern");
  return actor;
}

export const can = (actor: Pick<Actor, "perms">, perm: Perm) => actor.perms.has(perm);

/** Wie requireUser, verlangt aber ein Einzelrecht. Ohne Recht geht es zur Übersicht. */
export async function requirePermission(perm: Perm) {
  const actor = await requireUser();
  if (!can(actor, perm)) redirect("/");
  return actor;
}

/** Wie requireUser, verlangt aber die Rolle Admin. */
export async function requireAdmin() {
  const actor = await requireUser();
  if (actor.role !== "admin") redirect("/");
  return actor;
}
