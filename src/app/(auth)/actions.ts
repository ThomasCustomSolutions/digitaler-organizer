"use server";

import { getT } from "@/server/i18n";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { logActivity } from "@/server/activity";
import { sendPush } from "@/server/push";
import { getActor } from "@/lib/session";
import { hasRealEmail, PLACEHOLDER_DOMAIN } from "@/lib/login-name";
import { fullName } from "@/lib/person";
import { userForToken } from "@/server/welcome";

export type FormState = { error?: string; message?: string } | undefined;

const loginSchema = z.object({
  login: z.string().trim().min(1, "Bitte E-Mail oder Benutzername eingeben."),
  password: z.string().min(1, "Bitte das Passwort eingeben."),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };

  // Ohne @ ist es ein Benutzername: zugehörige (ggf. Platzhalter-)Adresse nachschlagen
  let email = parsed.data.login.toLowerCase();
  if (!email.includes("@")) {
    const u = await db.user.findUnique({ where: { username: email }, select: { email: true } });
    if (!u) {
      await logActivity({
        actor: null,
        actorName: parsed.data.login.slice(0, 100),
        action: "anmeldung_fehlgeschlagen",
        area: "konto",
        title: "Unbekannter Benutzername",
      });
      return { error: tr("Benutzername oder Passwort ist falsch.") };
    }
    email = u.email;
  }

  try {
    const { user } = await auth.api.signInEmail({
      body: { email, password: parsed.data.password },
      headers: await headers(),
    });
    await logActivity({ actor: user, action: "anmeldung", area: "konto", title: "Anmeldung", targetId: user.id });
    // Sprache: im Konto gespeicherte gilt, sonst die vor dem Login gewählte übernehmen
    const jar = await cookies();
    const row = await db.user.findUnique({ where: { id: user.id }, select: { locale: true } });
    if (row?.locale) jar.set(LOCALE_COOKIE, parseLocale(row.locale), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    else await db.user.update({ where: { id: user.id }, data: { locale: parseLocale(jar.get(LOCALE_COOKIE)?.value) } });
  } catch (e) {
    if (e instanceof APIError) {
      const banned = e.body?.code === "BANNED_USER";
      await logActivity({
        actor: null,
        actorName: parsed.data.login.slice(0, 100),
        action: "anmeldung_fehlgeschlagen",
        area: "konto",
        title: banned ? "Konto gesperrt" : "Falsches Passwort oder unbekannte Adresse",
      });
      return { error: banned ? tr("Dieses Konto ist gesperrt.") : tr("Anmeldedaten sind falsch.") };
    }
    throw e;
  }
  redirect("/");
}

const setupSchema = z
  .object({
    firstName: z.string().trim().min(1, "Bitte einen Vornamen eingeben.").max(100),
    lastName: z.string().trim().max(100).default(""),
    email: z.email("Bitte eine gültige E-Mail-Adresse eingeben."),
    password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen."),
    password2: z.string(),
  })
  .refine((d) => d.password === d.password2, { message: "Die Passwörter stimmen nicht überein." });

export async function setupFirstAdmin(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  if ((await db.user.count()) > 0) redirect("/login");

  const parsed = setupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const { firstName, lastName, email, password } = parsed.data;
  const name = fullName({ firstName, lastName });

  // Aufruf ohne Header = serverseitig vertrauenswürdig, nur für die Ersteinrichtung.
  const { user } = await auth.api.createUser({ body: { name, email, password, role: "admin" } });
  // Das Konto der Ersteinrichtung ist der Eigentümer (siehe src/server/owner.ts)
  await db.user.update({ where: { id: user.id }, data: { firstName, lastName, isOwner: true } });
  await logActivity({
    actor: user,
    action: "angelegt",
    area: "nutzer",
    title: `${name} (Admin, Eigentümer, Ersteinrichtung)`,
    targetId: user.id,
  });
  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect("/");
}

const RESET_MESSAGE =
  "Falls es das Konto gibt, ist die Anfrage unterwegs: per E-Mail mit einem Link oder, bei Konten ohne E-Mail, an die Administratoren. Sie geben dir dann ein Einmal-Passwort.";

export async function requestReset(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const input = z
    .string()
    .trim()
    .toLowerCase()
    .min(1, tr("Bitte E-Mail oder Benutzername eingeben."))
    .max(200)
    .safeParse(formData.get("login"));
  if (!input.success) return { error: tr(input.error.issues[0].message) };

  let email: string | null = input.data.includes("@") ? input.data : null;
  if (!email) {
    const u = await db.user.findUnique({
      where: { username: input.data },
      select: { id: true, name: true, email: true, banned: true, passwordRequestedAt: true },
    });
    if (u && !u.banned) {
      if (hasRealEmail(u.email)) email = u.email;
      else await requestFromAdmins(u);
    }
  }
  if (email && !email.endsWith(`@${PLACEHOLDER_DOMAIN}`)) {
    try {
      await auth.api.requestPasswordReset({ body: { email, redirectTo: "/passwort-neu" } });
    } catch (e) {
      console.error("[password-reset]", e);
      return { error: tr("Die E-Mail konnte gerade nicht verschickt werden. Bitte später erneut versuchen.") };
    }
  }
  // Immer dieselbe Antwort, damit niemand herausfinden kann, welche Konten es gibt
  return { message: tr(RESET_MESSAGE) };
}

/** Konto ohne E-Mail: Anfrage für die Admins vormerken und sie per Push benachrichtigen (höchstens stündlich). */
async function requestFromAdmins(u: { id: string; name: string; passwordRequestedAt: Date | null }) {
  const tr = await getT();
  const recent = u.passwordRequestedAt && Date.now() - u.passwordRequestedAt.getTime() < 60 * 60 * 1000;
  await db.user.update({ where: { id: u.id }, data: { passwordRequestedAt: new Date() } });
  if (recent) return;
  await logActivity({
    actor: u,
    action: "passwort_anfrage",
    area: "konto",
    title: "Über „Passwort vergessen“",
    targetId: u.id,
  });
  const admins = await db.user.findMany({ where: { role: "admin", banned: false }, select: { id: true } });
  await sendPush(
    admins.map((a) => a.id),
    {
      title: tr("Passwort-Anfrage"),
      body: tr("{name} hat das Passwort vergessen und braucht ein Einmal-Passwort.", { name: u.name }),
      url: "/admin/nutzer",
      tag: `pw-${u.id}`,
    },
  ).catch((e) => console.error("[push] Passwort-Anfrage", e));
}

const resetSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen."),
    password2: z.string(),
  })
  .refine((d) => d.password === d.password2, { message: "Die Passwörter stimmen nicht überein." });

export async function resetPassword(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  try {
    const owner = await db.verification.findFirst({
      where: { identifier: `reset-password:${parsed.data.token}` },
      select: { value: true },
    });
    await auth.api.resetPassword({ body: { token: parsed.data.token, newPassword: parsed.data.password } });
    const u = owner && (await db.user.findUnique({ where: { id: owner.value }, select: { id: true, name: true } }));
    if (u)
      await logActivity({
        actor: u,
        action: "passwort",
        area: "konto",
        title: "Über „Passwort vergessen“",
        targetId: u.id,
      });
  } catch (e) {
    if (e instanceof APIError) return { error: tr("Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.") };
    throw e;
  }
  redirect("/login?reset=1");
}

const ownPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Bitte das Einmal-Passwort eingeben."),
    password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen."),
    password2: z.string(),
  })
  .refine((d) => d.password === d.password2, { message: "Die Passwörter stimmen nicht überein." })
  .refine((d) => d.password !== d.currentPassword, { message: "Bitte ein anderes als das Einmal-Passwort wählen." });

/** Pflicht-Passwortwechsel nach einem Einmal-Passwort vom Admin. */
export async function setOwnPassword(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const actor = await getActor();
  if (!actor) redirect("/login");
  const parsed = ownPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.password,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError) return { error: tr("Das Einmal-Passwort ist falsch.") };
    throw e;
  }
  await db.user.update({ where: { id: actor.id }, data: { mustChangePassword: false } });
  await logActivity({
    actor,
    action: "passwort",
    area: "konto",
    title: "Eigenes Passwort nach Einmal-Passwort",
    targetId: actor.id,
  });
  redirect("/");
}

/** Einmallink (neues Konto ohne E-Mail): eigenes Passwort setzen und direkt anmelden. */
export async function acceptLoginLink(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const user = await userForToken(parsed.data.token);
  if (!user || user.banned) return { error: tr("Der Einmallink ist abgelaufen oder wurde schon benutzt. Bitte frag bei einem Admin einen neuen an.") };
  try {
    await auth.api.resetPassword({ body: { token: parsed.data.token, newPassword: parsed.data.password } });
  } catch (e) {
    if (e instanceof APIError) return { error: tr("Der Einmallink ist abgelaufen oder wurde schon benutzt. Bitte frag bei einem Admin einen neuen an.") };
    throw e;
  }
  await db.user.update({ where: { id: user.id }, data: { mustChangePassword: false, passwordRequestedAt: null } });
  await logActivity({ actor: user, action: "passwort", area: "konto", title: "Eigenes Passwort über Einmallink", targetId: user.id });
  await auth.api.signInEmail({ body: { email: user.email, password: parsed.data.password }, headers: await headers() });
  await logActivity({ actor: user, action: "anmeldung", area: "konto", title: "Anmeldung", targetId: user.id });
  const jar = await cookies();
  await db.user.update({ where: { id: user.id }, data: { locale: parseLocale(jar.get(LOCALE_COOKIE)?.value) } });
  redirect("/");
}
