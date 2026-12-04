"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { sendPush } from "@/server/push";
import type { FormState } from "@/app/(auth)/actions";

export async function updateName(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const name = z.string().trim().min(1, "Bitte einen Namen eingeben.").max(100).safeParse(formData.get("name"));
  if (!name.success) return { error: name.error.issues[0].message };
  await auth.api.updateUser({ body: { name: name.data }, headers: await headers() });
  revalidatePath("/", "layout");
  return { message: "Gespeichert." };
}

const pwSchema = z
  .object({
    currentPassword: z.string().min(1, "Bitte das aktuelle Passwort eingeben."),
    newPassword: z.string().min(8, "Das neue Passwort braucht mindestens 8 Zeichen."),
    newPassword2: z.string(),
  })
  .refine((d) => d.newPassword === d.newPassword2, { message: "Die neuen Passwörter stimmen nicht überein." });

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = pwSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError) return { error: "Das aktuelle Passwort ist falsch." };
    throw e;
  }
  return { message: "Passwort geändert. Andere Geräte wurden abgemeldet." };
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
  const user = await requireUser();
  const sent = await sendPush([user.id], {
    title: "Test-Benachrichtigung",
    body: "Erinnerungen kommen auf diesem Gerät an.",
    url: "/einstellungen",
  });
  return { sent };
}
