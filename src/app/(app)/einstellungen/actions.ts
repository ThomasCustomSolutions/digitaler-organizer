"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { sendPush } from "@/server/push";
import { isNewsTopic } from "@/lib/news";
import { findPlace } from "@/server/weather";
import { logActivity } from "@/server/activity";
import { WIDGETS, normalizeLayout } from "@/lib/dashboard";
import type { FormState } from "@/app/(auth)/actions";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

const profileSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(100),
  position: opt(100),
  phone: opt(50),
  mobile: opt(50),
});

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const { name, ...contact } = parsed.data;
  await auth.api.updateUser({ body: { name }, headers: await headers() });
  await db.user.update({ where: { id: user.id }, data: contact });
  revalidatePath("/", "layout");
  return { message: tr("Gespeichert.") };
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
  await db.user.update({ where: { id: user.id }, data: { dashboardHidden: hidden } });
  revalidatePath("/");
  return { message: tr("Gespeichert.") };
}

/** Übersicht: Reihenfolge und Größe der Bereiche speichern (Ziehen, Tastatur, Größenwahl). */
export async function saveDashboardLayout(layout: unknown) {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { dashboardLayout: normalizeLayout(layout) } });
  revalidatePath("/");
  revalidatePath("/big-screen");
}
