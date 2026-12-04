import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Liefert den angemeldeten Nutzer oder leitet zur Anmeldung um. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.user;
}

export const isGuest = (user: { role?: string | null }) => user.role === "guest";

/** Wie requireUser, aber keine Gäste. Gäste landen im Kalender. */
export async function requireMember() {
  const user = await requireUser();
  if (isGuest(user)) redirect("/kalender");
  return user;
}

/** Wie requireUser, verlangt aber die Rolle Admin. */
export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}
