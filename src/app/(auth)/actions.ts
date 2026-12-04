"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { logActivity } from "@/server/activity";

export type FormState = { error?: string; message?: string } | undefined;

const loginSchema = z.object({
  login: z.string().trim().min(1, "Bitte E-Mail oder Benutzername eingeben."),
  password: z.string().min(1, "Bitte das Passwort eingeben."),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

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
      return { error: "Benutzername oder Passwort ist falsch." };
    }
    email = u.email;
  }

  try {
    const { user } = await auth.api.signInEmail({
      body: { email, password: parsed.data.password },
      headers: await headers(),
    });
    await logActivity({ actor: user, action: "anmeldung", area: "konto", title: "Anmeldung", targetId: user.id });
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
      return { error: banned ? "Dieses Konto ist gesperrt." : "Anmeldedaten sind falsch." };
    }
    throw e;
  }
  redirect("/");
}

const setupSchema = z
  .object({
    name: z.string().trim().min(1, "Bitte einen Namen eingeben."),
    email: z.email("Bitte eine gültige E-Mail-Adresse eingeben."),
    password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen."),
    password2: z.string(),
  })
  .refine((d) => d.password === d.password2, { message: "Die Passwörter stimmen nicht überein." });

export async function setupFirstAdmin(_: FormState, formData: FormData): Promise<FormState> {
  if ((await db.user.count()) > 0) redirect("/login");

  const parsed = setupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, password } = parsed.data;

  // Aufruf ohne Header = serverseitig vertrauenswürdig, nur für die Ersteinrichtung.
  const { user } = await auth.api.createUser({ body: { name, email, password, role: "admin" } });
  await logActivity({
    actor: user,
    action: "angelegt",
    area: "nutzer",
    title: `${name} (Admin, Ersteinrichtung)`,
    targetId: user.id,
  });
  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect("/");
}

export async function requestReset(_: FormState, formData: FormData): Promise<FormState> {
  const email = z.email("Bitte eine gültige E-Mail-Adresse eingeben.").safeParse(formData.get("email"));
  if (!email.success) return { error: email.error.issues[0].message };
  try {
    await auth.api.requestPasswordReset({ body: { email: email.data, redirectTo: "/passwort-neu" } });
  } catch (e) {
    console.error("[password-reset]", e);
    return { error: "Die E-Mail konnte gerade nicht verschickt werden. Bitte später erneut versuchen." };
  }
  // Immer dieselbe Antwort, damit niemand herausfinden kann, welche Adressen registriert sind
  return { message: "Falls es ein Konto mit dieser Adresse gibt, ist eine E-Mail mit einem Link unterwegs." };
}

const resetSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen."),
    password2: z.string(),
  })
  .refine((d) => d.password === d.password2, { message: "Die Passwörter stimmen nicht überein." });

export async function resetPassword(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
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
    if (e instanceof APIError) return { error: "Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an." };
    throw e;
  }
  redirect("/login?reset=1");
}

export async function logout() {
  const session = await auth.api.getSession({ headers: await headers() });
  await auth.api.signOut({ headers: await headers() });
  if (session) await logActivity({ actor: session.user, action: "abgemeldet", area: "konto", title: "Abmeldung" });
  redirect("/login");
}
