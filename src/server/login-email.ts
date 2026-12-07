import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { hasRealEmail, placeholderEmail } from "@/lib/login-name";

/**
 * Ändert die Anmelde-E-Mail eines Kontos. Leer ist nur erlaubt, wenn das Konto einen
 * Benutzernamen hat (dann gilt wieder die Platzhalter-Adresse, Anmeldung per Benutzername).
 * Wer darf, prüft der Aufrufer (eigenes Konto mit Passwort, Admin mit Eigentümer-Schutz).
 */
export async function changeLoginEmail(
  userId: string,
  raw: unknown,
): Promise<{ error: string } | { before: string; after: string }> {
  const email = String(raw ?? "").trim().toLowerCase();
  const u = await db.user.findUnique({ where: { id: userId }, select: { email: true, username: true } });
  if (!u) return { error: "Unbekannt" };
  let next: string;
  if (!email) {
    if (!u.username) return { error: "Ohne Benutzernamen braucht das Konto eine E-Mail-Adresse zur Anmeldung." };
    next = placeholderEmail(u.username);
  } else {
    if (!z.email().safeParse(email).success || !hasRealEmail(email)) return { error: "Bitte eine gültige E-Mail-Adresse eingeben." };
    next = email;
  }
  const before = hasRealEmail(u.email) ? u.email : "";
  if (next === u.email) return { error: "Das ist schon die aktuelle Adresse." };
  const taken = await db.user.findFirst({ where: { email: next, id: { not: userId } }, select: { id: true } });
  if (taken) return { error: "Diese E-Mail-Adresse ist bereits vergeben." };
  await db.user.update({ where: { id: userId }, data: { email: next, emailVerified: false } });
  return { before, after: hasRealEmail(next) ? next : "" };
}
