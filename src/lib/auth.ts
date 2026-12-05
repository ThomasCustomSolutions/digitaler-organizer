import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

// Rollen: admin (verwaltet Konten), user (normaler Nutzer), guest (sieht nur öffentliche Termine)
const ac = createAccessControl(defaultStatements);
const roles = {
  admin: ac.newRole(adminAc.statements),
  user: ac.newRole({ user: [], session: [] }),
  guest: ac.newRole({ user: [], session: [] }),
};
import { db } from "@/lib/db";
import { resetPasswordMail, sendMail } from "@/server/mail";
import { hasRealEmail } from "@/lib/login-name";
import { parseLocale } from "@/lib/i18n";

export const auth = betterAuth({
  // Öffentliche Adresse der App. Auf Render wird RENDER_EXTERNAL_URL automatisch gesetzt.
  baseURL: process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Neue Konten legt nur ein Admin an (oder die Ersteinrichtung).
    disableSignUp: true,
    minPasswordLength: 8,
    // "Passwort vergessen": Link per E-Mail, 1 Stunde gültig
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      // Konten ohne echte E-Mail: Passwort setzt ein Admin neu
      if (!hasRealEmail(user.email)) return;
      // Fehler selbst protokollieren: Better Auth verschluckt sie, damit niemand
      // über die Antwort herausfinden kann, ob eine Adresse registriert ist.
      try {
        const row = await db.user.findUnique({ where: { id: user.id }, select: { locale: true, firstName: true } });
        await sendMail({ to: user.email, ...resetPasswordMail(row?.firstName || user.name, url, parseLocale(row?.locale)) });
      } catch (e) {
        console.error("[mail] Versand der Reset-Mail fehlgeschlagen:", e);
      }
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 Tage angemeldet bleiben
    updateAge: 60 * 60 * 24,
  },
  plugins: [
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
      ac,
      roles,
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
