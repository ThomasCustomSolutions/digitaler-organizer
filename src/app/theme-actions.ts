"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";
import { getActor } from "@/lib/session";
import { db } from "@/lib/db";

/** Speichert das gewählte Farbschema für dieses Gerät (Cookie, 1 Jahr). */
export async function setTheme(value: string) {
  const theme = parseTheme(value);
  (await cookies()).set(THEME_COOKIE, theme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: false,
  });
  revalidatePath("/", "layout");
}

/** Speichert die Sprache: als Cookie (auch vor dem Login) und im Nutzerkonto (für E-Mails, Push, andere Geräte). */
export async function setLocale(value: string) {
  const locale = parseLocale(value);
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const actor = await getActor();
  if (actor) await db.user.update({ where: { id: actor.id }, data: { locale } });
  revalidatePath("/", "layout");
}
