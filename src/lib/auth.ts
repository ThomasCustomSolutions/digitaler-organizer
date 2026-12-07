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
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { protectionError, type Guarded } from "@/server/owner";

// Admin-Endpunkte von Better Auth, die ein Konto verändern. Sie sind auch direkt per HTTP
// (/api/auth/admin/…) erreichbar, daher wird der Eigentümer-Schutz hier geprüft und nicht nur
// in den Server-Aktionen.
const GUARDED_ENDPOINTS: Record<string, Guarded> = {
  "/admin/remove-user": "loeschen",
  "/admin/ban-user": "sperren",
  "/admin/set-role": "rolle",
  "/admin/set-user-password": "passwort",
  "/admin/update-user": "profil",
  "/admin/revoke-user-sessions": "abmelden",
  "/admin/revoke-user-session": "abmelden",
  "/admin/impersonate-user": "anmelden_als",
};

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
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const kind = GUARDED_ENDPOINTS[ctx.path];
      if (!kind) return;
      const body = (ctx.body ?? {}) as Record<string, unknown>;
      let targetId = typeof body.userId === "string" ? body.userId : undefined;
      if (!targetId && typeof body.sessionToken === "string")
        targetId = (await db.session.findUnique({ where: { token: body.sessionToken }, select: { userId: true } }))?.userId;
      if (!targetId) return;
      const session = await getSessionFromCtx(ctx).catch(() => null);
      const actor = session ? { id: session.user.id, name: session.user.name } : null;
      const data = body.data as Record<string, unknown> | undefined;
      const newRole =
        kind === "rolle" ? String(body.role) : kind === "profil" && typeof data?.role === "string" ? data.role : undefined;
      const reason = await protectionError(actor, targetId, newRole !== undefined && kind === "profil" ? "rolle" : kind, newRole);
      if (reason) throw new APIError("FORBIDDEN", { message: reason, code: "OWNER_PROTECTED" });
    }),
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
