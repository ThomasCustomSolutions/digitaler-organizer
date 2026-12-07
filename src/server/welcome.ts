import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { makeT, type Locale } from "@/lib/i18n";

/** Wie lange ein Einmallink für neue Konten ohne E-Mail gilt. */
export const LOGIN_LINK_DAYS = 7;

/**
 * Einmallink-Tokens nutzen dasselbe Format wie „Passwort vergessen“ von Better Auth
 * (Verification „reset-password:<token>“ → Nutzer-ID). So setzt auth.api.resetPassword
 * das Passwort und verbraucht den Token, nur die Gültigkeit ist länger.
 */
export const tokenIdentifier = (token: string) => `reset-password:${token}`;

/** Öffentliche Adresse der App aus der aktuellen Anfrage (hinter Render/Proxy über X-Forwarded-*). */
export async function requestOrigin() {
  const h = await headers();
  const configured = process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return configured?.replace(/\/$/, "") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Erzeugt einen neuen Einmallink (ältere offene Links des Kontos werden ungültig). */
export async function createLoginLink(userId: string) {
  const token = randomBytes(24).toString("base64url");
  await db.verification.deleteMany({ where: { identifier: { startsWith: "reset-password:" }, value: userId } });
  await db.verification.create({
    data: {
      id: randomUUID(),
      identifier: tokenIdentifier(token),
      value: userId,
      expiresAt: new Date(Date.now() + LOGIN_LINK_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return `${await requestOrigin()}/willkommen?token=${token}`;
}

/** Gültiger Token → Konto (für die Willkommensseite), sonst null. */
export async function userForToken(token: string) {
  const v = await db.verification.findFirst({ where: { identifier: tokenIdentifier(token) } });
  if (!v || v.expiresAt < new Date()) return null;
  return db.user.findUnique({
    where: { id: v.value },
    select: { id: true, name: true, firstName: true, email: true, username: true, banned: true },
  });
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Mail an ein neues Konto mit Anmeldename und Einmal-Passwort. */
export function welcomeMail(
  p: { name: string; loginName: string; password: string; url: string },
  locale: Locale = "de",
) {
  const tr = makeT(locale);
  const subject = tr("Dein Zugang zum Organizer");
  const hello = tr("Hallo {name},", { name: p.name });
  const intro = tr("für dich wurde ein Konto im Organizer angelegt. Melde dich mit diesen Daten an:");
  const userLine = `${tr("Anmeldename")}: ${p.loginName}`;
  const pwLine = `${tr("Einmal-Passwort")}: ${p.password}`;
  const after = tr("Nach der ersten Anmeldung legst du direkt ein eigenes Passwort fest. Das Einmal-Passwort gilt danach nicht mehr.");
  const button = tr("Zur Anmeldung");
  const text = `${hello}\n\n${intro}\n\n${userLine}\n${pwLine}\n\n${p.url}\n\n${after}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#1b1f27">
  <h2 style="margin:0 0 12px">${escapeHtml(subject)}</h2>
  <p>${escapeHtml(hello)}</p>
  <p>${escapeHtml(intro)}</p>
  <p style="background:#f2f4f7;border-radius:8px;padding:12px 16px;font-family:ui-monospace,monospace">${escapeHtml(userLine)}<br>${escapeHtml(pwLine)}</p>
  <p style="margin:24px 0"><a href="${escapeHtml(p.url)}" style="background:#ff8c2a;color:#05070f;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block;font-weight:600">${escapeHtml(button)}</a></p>
  <p style="color:#667085;font-size:13px">${escapeHtml(after)}</p>
</div>`;
  return { subject: `${subject} · Organizer`, text, html };
}
