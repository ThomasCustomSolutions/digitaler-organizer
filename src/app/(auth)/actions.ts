"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export type FormState = { error?: string; message?: string } | undefined;

const loginSchema = z.object({
  email: z.email("Bitte eine gültige E-Mail-Adresse eingeben."),
  password: z.string().min(1, "Bitte das Passwort eingeben."),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) {
      if (e.body?.code === "BANNED_USER") return { error: "Dieses Konto ist gesperrt." };
      return { error: "E-Mail oder Passwort ist falsch." };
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
  await auth.api.createUser({ body: { name, email, password, role: "admin" } });
  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect("/");
}

export async function logout() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
