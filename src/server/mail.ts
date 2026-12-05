import { makeT, type Locale } from "@/lib/i18n";
import "server-only";

/**
 * E-Mail-Versand über eine Web-API (Render Free blockt SMTP-Ports).
 * Unterstützt Brevo (BREVO_API_KEY) und Resend (RESEND_API_KEY).
 * Absender: MAIL_FROM, z. B. "organizer@deine-domain.de" bzw. die bei Brevo bestätigte Adresse.
 * Ist kein Dienst eingerichtet, wird die Mail nur ins Server-Log geschrieben.
 */
export type Mail = { to: string; subject: string; text: string; html: string };

export function mailConfigured() {
  return !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) && !!process.env.MAIL_FROM;
}

export async function sendMail(mail: Mail) {
  const from = process.env.MAIL_FROM;
  const fromName = process.env.MAIL_FROM_NAME || "Organizer";

  if (process.env.BREVO_API_KEY && from) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: from, name: fromName },
        to: [{ email: mail.to }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
      }),
    });
    if (!res.ok) throw new Error(`Brevo: ${res.status} ${await res.text()}`);
    return;
  }

  if (process.env.RESEND_API_KEY && from) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: `${fromName} <${from}>`, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!res.ok) throw new Error(`Resend: ${res.status} ${await res.text()}`);
    return;
  }

  // Kein Dienst eingerichtet: nur protokollieren (sichtbar im Render-Log)
  console.warn(`[mail] Kein Mail-Dienst eingerichtet. Mail an ${mail.to}: ${mail.subject}\n${mail.text}`);
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function resetPasswordMail(name: string, url: string, locale: Locale = "de"): Omit<Mail, "to"> {
  const tr = makeT(locale);
  const hello = tr("Hallo {name},", { name });
  const intro = tr("du hast ein neues Passwort für den Organizer angefordert. Der Link ist 1 Stunde gültig.");
  const ignore = tr("Wenn du das nicht warst, kannst du diese Mail ignorieren. Dein Passwort bleibt dann unverändert.");
  const button = tr("Neues Passwort festlegen");
  const subject = tr("Passwort zurücksetzen");
  const text = `${hello}\n\n${intro}\n\n${url}\n\n${ignore}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#1b1f27">
  <h2 style="margin:0 0 12px">${escapeHtml(subject)}</h2>
  <p>${escapeHtml(hello)}</p>
  <p>${escapeHtml(intro)}</p>
  <p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">${escapeHtml(button)}</a></p>
  <p style="color:#667085;font-size:13px">${escapeHtml(ignore)}</p>
</div>`;
  return { subject: `${subject} · Organizer`, text, html };
}
