/**
 * Konten ohne E-Mail: Better Auth braucht intern eine eindeutige Adresse. Wir
 * vergeben dann <benutzername>@kein-mail.invalid (die Endung .invalid ist für
 * solche Zwecke reserviert und kann nie eine echte Adresse sein).
 */
export const PLACEHOLDER_DOMAIN = "kein-mail.invalid";

export const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

export const placeholderEmail = (username: string) => `${username}@${PLACEHOLDER_DOMAIN}`;

export const hasRealEmail = (email: string) => !email.toLowerCase().endsWith(`@${PLACEHOLDER_DOMAIN}`);

/** Was als Anmeldename angezeigt wird: echte E-Mail, sonst der Benutzername. */
export function loginLabel(u: { email: string; username?: string | null }) {
  if (hasRealEmail(u.email)) return u.email;
  return u.username ?? u.email.split("@")[0];
}
