"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { sendPush } from "@/server/push";
import { isNewsTopic } from "@/lib/news";
import { findPlace } from "@/server/weather";
import { logActivity } from "@/server/activity";
import { WIDGETS, isReportWidget, isWidget, normalizeHidden, normalizeLayout, reportIdOf, reportWidgetKey, type LayoutItem } from "@/lib/dashboard";
import { parseSavedReports } from "@/lib/reports";
import type { FormState } from "@/app/(auth)/actions";
import { generateKey } from "@/server/api/core";
import { saveProfile } from "@/server/profile";
import { changeLoginEmail } from "@/server/login-email";

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const res = await saveProfile(user.id, formData);
  if ("error" in res) return { error: tr(res.error) };
  revalidatePath("/", "layout");
  return { message: tr("Gespeichert.") };
}

/** Eigene Anmelde-E-Mail ändern, bestätigt mit dem aktuellen Passwort. */
export async function changeEmail(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const password = String(formData.get("password") ?? "");
  if (!password) return { error: tr("Bitte das aktuelle Passwort eingeben.") };
  try {
    await auth.api.verifyPassword({ body: { password }, headers: await headers() });
  } catch {
    return { error: tr("Das aktuelle Passwort ist falsch.") };
  }
  const res = await changeLoginEmail(user.id, formData.get("email"));
  if ("error" in res) return { error: tr(res.error) };
  await logActivity({
    actor: user,
    action: "geaendert",
    area: "konto",
    title: `E-Mail: ${res.before || "–"} → ${res.after || "–"}`,
    targetId: user.id,
  });
  revalidatePath("/", "layout");
  return {
    message: res.after
      ? tr("E-Mail geändert. Melde dich ab jetzt mit {email} an.", { email: res.after })
      : tr("E-Mail entfernt. Melde dich ab jetzt mit deinem Benutzernamen an."),
  };
}

const pwSchema = z
  .object({
    currentPassword: z.string().min(1, "Bitte das aktuelle Passwort eingeben."),
    newPassword: z.string().min(8, "Das neue Passwort braucht mindestens 8 Zeichen."),
    newPassword2: z.string(),
  })
  .refine((d) => d.newPassword === d.newPassword2, { message: "Die neuen Passwörter stimmen nicht überein." });

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const parsed = pwSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError) return { error: tr("Das aktuelle Passwort ist falsch.") };
    throw e;
  }
  await logActivity({
    actor: user,
    action: "passwort",
    area: "konto",
    title: "In den Einstellungen",
    targetId: user.id,
  });
  return { message: tr("Passwort geändert. Andere Geräte wurden abgemeldet.") };
}

const subSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

export async function savePushSubscription(sub: unknown) {
  const user = await requireUser();
  const s = subSchema.parse(sub);
  await db.pushSubscription.upsert({
    where: { endpoint: s.endpoint },
    create: { endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, userId: user.id },
    update: { p256dh: s.keys.p256dh, auth: s.keys.auth, userId: user.id },
  });
}

export async function deletePushSubscription(endpoint: string) {
  const user = await requireUser();
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: user.id } });
}

export async function sendTestPush() {
  const tr = await getT();
  const user = await requireUser();
  const sent = await sendPush([user.id], {
    title: tr("Test-Benachrichtigung"),
    body: tr("Erinnerungen kommen auf diesem Gerät an."),
    url: "/einstellungen",
  });
  return { sent };
}

export async function saveNewsTopics(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const topics = [...new Set(formData.getAll("topic").map(String))].filter(isNewsTopic);
  await db.user.update({ where: { id: user.id }, data: { newsTopics: topics } });
  revalidatePath("/");
  return { message: topics.length ? tr("Gespeichert.") : tr("Gespeichert. Der Nachrichten-Bereich ist ausgeblendet.") };
}

export async function saveWeatherCity(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const city = z
    .string()
    .trim()
    .max(100)
    .parse(formData.get("city") ?? "");
  if (!city) {
    await db.user.update({ where: { id: user.id }, data: { weatherCity: "" } });
    revalidatePath("/");
    return { message: tr("Wetter ausgeblendet.") };
  }
  let place;
  try {
    place = await findPlace(city);
  } catch {
    return { error: tr("Der Wetterdienst ist gerade nicht erreichbar. Bitte später erneut versuchen.") };
  }
  if (!place) return { error: tr("„{city}“ wurde nicht gefunden.", { city }) };
  await db.user.update({
    where: { id: user.id },
    data: { weatherCity: place.name, weatherLat: place.lat, weatherLon: place.lon },
  });
  revalidatePath("/");
  return { message: tr("Gespeichert: {name}.", { name: place.name }) };
}

/** Kalender-Abo: neuen geheimen Link erzeugen (der alte wird ungültig) oder das Abo beenden. */
export async function setCalendarFeed(enabled: boolean) {
  const user = await requireUser();
  const { randomBytes } = await import("node:crypto");
  await db.user.update({
    where: { id: user.id },
    data: { calendarToken: enabled ? randomBytes(24).toString("base64url") : null },
  });
  revalidatePath("/einstellungen");
}

/** Übersicht anpassen: welche Bereiche ausgeblendet sind. */
export async function saveDashboard(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const shown = new Set(formData.getAll("widget").map(String));
  const hidden = WIDGETS.map((w) => w.key).filter((k) => !shown.has(k));
  // Eigene Auswertungen: angehakte kommen (falls neu) hinten mit Größe „Mittel“ dazu, die anderen fallen weg
  const reports = new Set(formData.getAll("bericht").map((id) => reportWidgetKey(String(id))));
  const me = await db.user.findUnique({ where: { id: user.id }, select: { dashboardLayout: true, savedReports: true } });
  const existing = new Set(parseSavedReports(me?.savedReports).map((r) => reportWidgetKey(r.id)));
  // Formulare ohne Auswertungs-Auswahl (Marker „berichte“) lassen die Auswertungen unverändert
  const touch = formData.has("berichte");
  const layout = normalizeLayout(me?.dashboardLayout).filter((l) => !touch || !isReportWidget(l.key) || reports.has(l.key));
  if (touch) for (const k of reports) if (existing.has(k) && !layout.some((l) => l.key === k)) layout.push({ key: k, size: "m" });
  // Admins: „Nur ich / Alles“ für Aufgaben-Kacheln und Aufgaben-Bereich (nur wer alle Aufgaben sehen darf)
  const scope = formData.get("scope");
  const scopeData = (scope === "ich" || scope === "alle") && can(user, "aufgaben.alle") ? { dashboardScope: scope } : {};
  await db.user.update({
    where: { id: user.id },
    data: { dashboardHidden: hidden, dashboardLayout: normalizeLayout(layout), ...scopeData },
  });
  revalidatePath("/");
  revalidatePath("/big-screen");
  return { message: tr("Gespeichert.") };
}

/** Ausgeblendete Bereiche speichern; das Layout wird dabei auf den aktuellen Stand gebracht (z. B. „Wetter“ eigenständig). */
async function saveHidden(userId: string, hidden: string[]) {
  const me = await db.user.findUnique({ where: { id: userId }, select: { dashboardLayout: true } });
  await db.user.update({
    where: { id: userId },
    data: { dashboardHidden: hidden, dashboardLayout: normalizeLayout(me?.dashboardLayout) },
  });
}

/** Übersicht: einen Bereich über das rote X im Anordnen-Modus ausblenden (zurück über „Anpassen“). */
export async function hideDashboardWidget(key: string) {
  const user = await requireUser();
  if (isReportWidget(key)) {
    // Auswertung: einfach aus dem Layout nehmen (zurück über „Anpassen“)
    const me = await db.user.findUnique({ where: { id: user.id }, select: { dashboardLayout: true } });
    const layout = normalizeLayout(me?.dashboardLayout).filter((l) => l.key !== key);
    await db.user.update({ where: { id: user.id }, data: { dashboardLayout: layout } });
    revalidatePath("/");
    revalidatePath("/big-screen");
    return;
  }
  if (!isWidget(key)) return;
  const me = await db.user.findUnique({ where: { id: user.id }, select: { dashboardHidden: true, dashboardLayout: true } });
  const hidden = normalizeHidden(me?.dashboardHidden ?? [], me?.dashboardLayout);
  if (!hidden.includes(key)) hidden.push(key);
  await saveHidden(user.id, hidden);
  revalidatePath("/");
  revalidatePath("/big-screen");
}

/** Übersicht: Reihenfolge und Größe der Bereiche speichern (Ziehen, Tastatur, Größenwahl). */
export async function saveDashboardLayout(layout: unknown) {
  const user = await requireUser();
  const me = await db.user.findUnique({ where: { id: user.id }, select: { savedReports: true } });
  const ids = new Set(parseSavedReports(me?.savedReports).map((r) => r.id));
  const clean: LayoutItem[] = normalizeLayout(layout).filter((l) => !isReportWidget(l.key) || ids.has(reportIdOf(l.key)));
  await db.user.update({ where: { id: user.id }, data: { dashboardLayout: clean } });
  revalidatePath("/");
  revalidatePath("/big-screen");
}

/** Hat der Nutzer überhaupt ein API-Recht? Nur dann darf er Schlüssel anlegen. */
const hasApiAccess = (perms: Set<string>) => [...perms].some((p) => p.startsWith("api."));

const apiKeySchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(60),
  canWrite: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  days: z.enum(["30", "90", "365", "0"]).default("90"),
});

/** Neuen API-Schlüssel anlegen. Der Schlüssel wird nur in dieser Antwort einmal gezeigt. */
export async function createApiKey(_: (FormState & { key?: string }) | undefined, formData: FormData): Promise<FormState & { key?: string }> {
  const tr = await getT();
  const user = await requireUser();
  if (!hasApiAccess(user.perms)) return { error: tr("Du hast keinen API-Zugriff. Ein Admin kann ihn unter Nutzerverwaltung → Rechte freigeben.") };
  const parsed = apiKeySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const active = await db.apiKey.count({ where: { userId: user.id, revokedAt: null } });
  if (active >= 10) return { error: tr("Höchstens {n} aktive Schlüssel. Bitte erst einen widerrufen.", { n: 10 }) };
  const { raw, hash, prefix } = generateKey();
  const days = Number(parsed.data.days);
  await db.apiKey.create({
    data: {
      name: parsed.data.name,
      canWrite: parsed.data.canWrite,
      expiresAt: days ? new Date(Date.now() + days * 86_400_000) : null,
      hash,
      prefix,
      userId: user.id,
    },
  });
  await logActivity({ actor: user, action: "api_schluessel", area: "konto", title: parsed.data.name });
  revalidatePath("/einstellungen");
  return { key: raw, message: tr("Schlüssel angelegt.") };
}

export async function revokeApiKey(id: string) {
  const user = await requireUser();
  const key = await db.apiKey.findFirst({ where: { id, userId: user.id, revokedAt: null } });
  if (!key) return;
  await db.apiKey.update({ where: { id }, data: { revokedAt: new Date() } });
  await logActivity({ actor: user, action: "api_widerrufen", area: "konto", title: key.name });
  revalidatePath("/einstellungen");
}
