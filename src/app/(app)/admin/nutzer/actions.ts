"use server";

import { getLocale, getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalize, ROLE_LABELS } from "@/lib/permissions";
import { hasRealEmail, placeholderEmail, USERNAME_RE } from "@/lib/login-name";
import { freeUsername } from "@/lib/username";
import { generatePassword } from "@/lib/password";
import { mailConfigured, sendMail } from "@/server/mail";
import { createLoginLink, LOGIN_LINK_DAYS, requestOrigin, welcomeMail } from "@/server/welcome";
import { fillDemoData } from "@/server/demo-data";
import { requireAdmin } from "@/lib/session";
import { logActivity } from "@/server/activity";
import { collectPurge, executePurge } from "@/server/purge";
import { protectionError, transferOwner, type Guarded } from "@/server/owner";
import { changeLoginEmail } from "@/server/login-email";
import { fullName } from "@/lib/person";
import { saveProfile } from "@/server/profile";
import type { FormState } from "@/app/(auth)/actions";

// Alle Aktionen laufen über die Admin-API von Better Auth. Sie prüft die
// Admin-Rolle zusätzlich serverseitig anhand der Sitzung.

function errorText(e: unknown) {
  if (e instanceof APIError) {
    const code = e.body?.code;
    if (code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL")
      return "Diese E-Mail-Adresse ist bereits vergeben.";
    if (code === "PASSWORD_TOO_SHORT") return "Das Passwort braucht mindestens 8 Zeichen.";
    return e.body?.message ?? "Aktion fehlgeschlagen.";
  }
  throw e;
}

const createSchema = z
  .object({
    firstName: z.string().trim().min(1, "Bitte einen Vornamen eingeben.").max(100),
    lastName: z.string().trim().max(100).default(""),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .refine((v) => !v || USERNAME_RE.test(v), "Benutzername: 3 bis 30 Zeichen, nur a-z, 0-9, Punkt, - und _."),
    /** "1", solange der Benutzername der automatische Vorschlag aus dem Namen ist */
    usernameAuto: z.string().optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .refine((v) => !v || z.email().safeParse(v).success, "Bitte eine gültige E-Mail-Adresse eingeben."),
    role: z.enum(["user", "admin", "guest"]),
  })
  .refine((d) => d.username || d.email, "Bitte einen Benutzernamen oder eine E-Mail-Adresse angeben.");

/** Ergebnis von „Neuen Nutzer anlegen“: bei Bedarf Einmal-Passwort oder Einmallink zum Weitergeben. */
export type CreateUserState =
  | (FormState & { secret?: { kind: "passwort" | "link"; value: string }; loginName?: string })
  | undefined;

/**
 * Neues Konto mit automatisch erzeugtem Einmal-Passwort (beim ersten Login ändern).
 * Mit E-Mail: Zugangsdaten per Mail. Klappt der Versand nicht, sieht der Admin das Passwort.
 * Ohne E-Mail: Einmallink, über den die Person direkt ein eigenes Passwort festlegt.
 */
export async function createUser(_: CreateUserState, formData: FormData): Promise<CreateUserState> {
  const tr = await getT();
  const admin = await requireAdmin();
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const { email, firstName, lastName, usernameAuto, ...base } = parsed.data;
  let username = parsed.data.username;
  const rest = { role: base.role, name: fullName({ firstName, lastName }) };
  const taken = async (name: string) => !!(await db.user.findUnique({ where: { username: name }, select: { id: true } }));
  if (username && (await taken(username))) {
    // Automatischer Vorschlag: einfach durchnummerieren (maxmustermann2 …)
    if (usernameAuto === "1") username = await freeUsername(username, taken);
    else return { error: tr("Dieser Benutzername ist bereits vergeben.") };
  }
  const password = generatePassword();
  let userId: string;
  try {
    const { user } = await auth.api.createUser({
      body: { ...rest, password, email: email || placeholderEmail(username) },
      headers: await headers(),
    });
    userId = user.id;
    await db.user.update({
      where: { id: user.id },
      data: { firstName, lastName, mustChangePassword: true, ...(username ? { username } : {}) },
    });
    await logActivity({
      actor: admin,
      action: "angelegt",
      area: "nutzer",
      title: `${rest.name} (${ROLE_LABELS[rest.role]})`,
      targetId: user.id,
    });
  } catch (e) {
    return { error: tr(errorText(e)) };
  }
  revalidatePath("/admin/nutzer");
  const loginName = username || email;

  if (!email) {
    const link = await createLoginLink(userId);
    return {
      message: tr("{name} wurde angelegt. Gib den Einmallink an die Person weiter: Darüber legt sie ihr Passwort fest und ist gleich angemeldet. Gültig {days} Tage.", { name: rest.name, days: LOGIN_LINK_DAYS }),
      secret: { kind: "link", value: link },
      loginName,
    };
  }

  try {
    if (!mailConfigured()) throw new Error("Kein Mail-Dienst eingerichtet");
    const origin = await requestOrigin();
    await sendMail({
      to: email,
      ...welcomeMail({ name: firstName, loginName, password, url: `${origin}/login` }, await getLocale()),
    });
    return { message: tr("{name} wurde angelegt. Das Einmal-Passwort ist per Mail an {email} unterwegs.", { name: rest.name, email }), loginName };
  } catch (e) {
    console.error("[mail] Zugangsdaten für neues Konto nicht verschickt:", e);
    return {
      message: tr("{name} wurde angelegt, aber die Mail konnte nicht verschickt werden. Gib das Einmal-Passwort bitte persönlich weiter.", { name: rest.name }),
      secret: { kind: "passwort", value: password },
      loginName,
    };
  }
}

/** Neuer Einmallink für ein Konto ohne E-Mail (ältere Links verfallen), z. B. wenn der erste abgelaufen ist. */
export async function newLoginLink(userId: string): Promise<{ link?: string; error?: string }> {
  const tr = await getT();
  const admin = await guardSelf(userId, "passwort");
  const u = await db.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  if (!u) return { error: tr("Unbekannt") };
  if (hasRealEmail(u.email)) return { error: tr("Konten mit E-Mail nutzen „Passwort vergessen“ oder ein Einmal-Passwort.") };
  const link = await createLoginLink(userId);
  await db.user.update({ where: { id: userId }, data: { passwordRequestedAt: null } });
  await logActivity({ actor: admin, action: "passwort", area: "nutzer", title: `${u.name} (Einmallink)`, targetId: userId });
  return { link };
}

async function guardSelf(userId: string, kind: Guarded, newRole?: string) {
  const admin = await requireAdmin();
  if (admin.id === userId) throw new Error("Das eigene Konto kann hier nicht geändert werden.");
  const reason = await protectionError(admin, userId, kind, newRole);
  if (reason) throw new Error(reason);
  return admin;
}

/** Wie guardSelf, liefert den Grund aber als Text für Formulare. */
async function guardForm(userId: string, kind: Guarded) {
  const admin = await requireAdmin();
  const reason = await protectionError(admin, userId, kind);
  return { admin, reason };
}

const nameOf = async (userId: string) =>
  {
  const tr = await getT();
  return (await db.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? tr("Unbekannt");
};

export async function setRole(userId: string, formData: FormData) {
  const role = z.enum(["user", "admin", "guest"]).parse(formData.get("role"));
  const admin = await guardSelf(userId, "rolle", role);
  await auth.api.setRole({ body: { userId, role }, headers: await headers() });
  // Neue Rolle = deren Standardrechte
  await db.user.update({ where: { id: userId }, data: { customPermissions: false, permissions: [] } });
  await logActivity({
    actor: admin,
    action: "rolle",
    area: "nutzer",
    title: `${await nameOf(userId)} → ${ROLE_LABELS[role]}`,
    targetId: userId,
  });
  revalidatePath("/admin/nutzer");
}

/** Speichert die Einzelrechte eines Nutzers (überschreibt die Standardrechte der Rolle). */
export async function setPermissions(userId: string, _: FormState, formData: FormData): Promise<FormState> {
  const admin = await guardSelf(userId, "rechte");
  const perms = [...normalize(formData.getAll("perm").map(String))];
  await db.user.update({ where: { id: userId }, data: { customPermissions: true, permissions: perms } });
  await logActivity({
    actor: admin,
    action: "rechte",
    area: "nutzer",
    title: `${await nameOf(userId)}: ${perms.length} Einzelrechte`,
    targetId: userId,
  });
  revalidatePath("/admin/nutzer");
  redirect(`/admin/nutzer/${userId}?gespeichert`);
}

/** Setzt die Rechte zurück auf die Standardrechte der Rolle. */
export async function resetPermissions(userId: string) {
  const admin = await guardSelf(userId, "rechte");
  await db.user.update({ where: { id: userId }, data: { customPermissions: false, permissions: [] } });
  await logActivity({
    actor: admin,
    action: "rechte",
    area: "nutzer",
    title: `${await nameOf(userId)}: Standardrechte der Rolle`,
    targetId: userId,
  });
  revalidatePath("/admin/nutzer");
}

export async function toggleBan(userId: string, banned: boolean) {
  const admin = await guardSelf(userId, "sperren");
  if (banned) await auth.api.unbanUser({ body: { userId }, headers: await headers() });
  else await auth.api.banUser({ body: { userId }, headers: await headers() });
  await logActivity({
    actor: admin,
    action: banned ? "entsperrt" : "gesperrt",
    area: "nutzer",
    title: await nameOf(userId),
    targetId: userId,
  });
  revalidatePath("/admin/nutzer");
}

export async function resetPassword(userId: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const { admin, reason } = await guardForm(userId, "passwort");
  if (reason) return { error: tr(reason) };
  const pw = z.string().min(8, tr("Mindestens 8 Zeichen.")).safeParse(formData.get("password"));
  if (!pw.success) return { error: tr(pw.error.issues[0].message) };
  const once = formData.get("once") === "on";
  try {
    await auth.api.setUserPassword({ body: { userId, newPassword: pw.data }, headers: await headers() });
  } catch (e) {
    return { error: tr(errorText(e)) };
  }
  await db.user.update({ where: { id: userId }, data: { mustChangePassword: once, passwordRequestedAt: null } });
  await logActivity({
    actor: admin,
    action: "passwort",
    area: "nutzer",
    title: `${await nameOf(userId)} (durch Admin${once ? tr(", Einmal-Passwort") : ""})`,
    targetId: userId,
  });
  // Kein revalidatePath: sonst verschwindet das Formular samt Bestätigung sofort.
  // „Schließen“ lädt die Liste neu.
  return { message: once ? tr("Einmal-Passwort gesetzt. Bitte persönlich weitergeben.") : tr("Passwort gesetzt.") };
}

/** Profil eines Nutzers durch einen Admin bearbeiten (gleiche Felder wie in den Einstellungen). */
export async function updateUserProfile(userId: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const { admin, reason } = await guardForm(userId, "profil");
  if (reason) return { error: tr(reason) };
  const res = await saveProfile(userId, formData);
  if ("error" in res) return { error: tr(res.error) };
  if (userId !== admin.id)
    await logActivity({ actor: admin, action: "geaendert", area: "nutzer", title: `${res.name}: Profil`, targetId: userId });
  revalidatePath("/", "layout");
  return { message: tr("Gespeichert.") };
}

/** Anmelde-E-Mail eines anderen Kontos ändern (nicht das Eigentümer-Konto; das eigene über die Einstellungen). */
export async function setUserEmail(userId: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const { admin, reason } = await guardForm(userId, "profil");
  if (reason) return { error: tr(reason) };
  if (admin.id === userId) return { error: tr("Die eigene E-Mail änderst du in den Einstellungen.") };
  const res = await changeLoginEmail(userId, formData.get("email"));
  if ("error" in res) return { error: tr(res.error) };
  await logActivity({
    actor: admin,
    action: "geaendert",
    area: "nutzer",
    title: `${await nameOf(userId)}: E-Mail ${res.before || "–"} → ${res.after || "–"}`,
    targetId: userId,
  });
  revalidatePath("/admin/nutzer");
  return { message: tr("E-Mail geändert.") };
}

/** Offene Passwort-Anfrage verwerfen (z. B. wenn sie nicht vom Nutzer selbst kam). */
export async function dismissPasswordRequest(userId: string) {
  const { reason } = await guardForm(userId, "passwort");
  if (reason) throw new Error(reason);
  await db.user.update({ where: { id: userId }, data: { passwordRequestedAt: null } });
  revalidatePath("/admin/nutzer");
}

/** Füllt das eigene Konto mit Beispielen (Termine, Aufgaben, Kontakte, Dokumente). */
export async function loadDemoData() {
  const admin = await requireAdmin();
  const { created } = await fillDemoData(admin.id);
  if (created)
    await logActivity({ actor: admin, action: "demo", area: "nutzer", title: "Beispieldaten im eigenen Konto" });
  revalidatePath("/", "layout");
  redirect(`/admin/nutzer?demo=${created ? "ok" : "vorhanden"}`);
}

/**
 * Entfernt Konten samt ihren Daten und Spuren (Vorschau unter /admin/nutzer/bereinigen).
 * Gelöscht wird nur, was in der Vorschau angehakt war; die Liste wird dafür frisch gesammelt.
 */
export async function purgeUsers(formData: FormData) {
  const admin = await requireAdmin();
  let ids = formData.getAll("id").map(String).filter((id) => id !== admin.id);
  // Eigentümer-Konto ist nie dabei; ein Versuch wird protokolliert
  const blocked = new Set<string>();
  for (const id of ids) if (await protectionError(admin, id, "loeschen")) blocked.add(id);
  ids = ids.filter((id) => !blocked.has(id));
  if (!ids.length) redirect("/admin/nutzer/bereinigen");
  if (formData.get("backup") !== "on") redirect(`/admin/nutzer/bereinigen?ids=${ids.join(",")}&fehler=sicherung`);
  const data = await collectPurge(ids, admin.id);
  const result = await executePurge(
    data,
    admin.id,
    new Set(formData.getAll("del").map(String)),
    new Set(formData.getAll("account").map(String)),
  );
  await logActivity({
    actor: admin,
    action: "bereinigt",
    area: "nutzer",
    title: `${result.accounts} Konten, ${result.entries} Einträge, ${result.logs} Protokolleinträge`,
  });
  revalidatePath("/", "layout");
  redirect(`/admin/nutzer/bereinigen?fertig=${result.accounts}-${result.entries}-${result.logs}`);
}

/**
 * Übergibt die Eigentümer-Rolle (nur der Eigentümer selbst, mit seinem Passwort bestätigt).
 * Das neue Konto wird Admin und Eigentümer, das eigene bleibt Admin.
 */
export async function transferOwnership(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const me = await requireAdmin();
  if (!me.isOwner) return { error: tr("Nur der Eigentümer kann die Rolle übergeben.") };
  const toId = String(formData.get("userId") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!toId) return { error: tr("Bitte ein Konto wählen.") };
  try {
    await auth.api.verifyPassword({ body: { password }, headers: await headers() });
  } catch {
    return { error: tr("Das Passwort stimmt nicht.") };
  }
  let to: { name: string };
  try {
    to = await transferOwner(me.id, toId);
  } catch (e) {
    return { error: tr((e as Error).message) };
  }
  await logActivity({ actor: me, action: "eigentuemer", area: "nutzer", title: `${me.name} → ${to.name}`, targetId: toId });
  revalidatePath("/", "layout");
  redirect("/admin/nutzer?eigentuemer=uebergeben");
}
