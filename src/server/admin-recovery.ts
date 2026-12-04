import "server-only";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Notfall-Zugang: Sind beim Start ADMIN_RESET_EMAIL und ADMIN_RESET_PASSWORD
 * gesetzt, bekommt dieses Konto das neue Passwort, wird entsperrt und zum Admin.
 * Danach die beiden Variablen wieder löschen!
 */
export async function applyAdminRecovery() {
  const email = process.env.ADMIN_RESET_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_RESET_PASSWORD;
  if (!email || !password) return;

  if (password.length < 8) {
    console.error("[admin-recovery] ADMIN_RESET_PASSWORD braucht mindestens 8 Zeichen.");
    return;
  }
  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`[admin-recovery] Kein Konto mit der E-Mail ${email} gefunden.`);
    return;
  }

  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  const account = await db.account.findFirst({ where: { userId: user.id, providerId: "credential" } });
  if (account) await ctx.internalAdapter.updatePassword(user.id, hash);
  else
    await db.account.create({
      data: { id: crypto.randomUUID(), accountId: user.id, providerId: "credential", userId: user.id, password: hash },
    });
  await db.user.update({ where: { id: user.id }, data: { role: "admin", banned: false, banReason: null, banExpires: null } });
  await db.session.deleteMany({ where: { userId: user.id } });

  console.warn(
    `[admin-recovery] Passwort für ${email} neu gesetzt. Bitte ADMIN_RESET_EMAIL und ADMIN_RESET_PASSWORD jetzt wieder entfernen.`,
  );
}
