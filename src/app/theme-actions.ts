"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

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
