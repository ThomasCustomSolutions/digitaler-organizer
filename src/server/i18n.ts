import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, makeT, parseLocale } from "@/lib/i18n";

/** Sprache der aktuellen Anfrage (Cookie „lang“, beim Anmelden aus dem Nutzerkonto gesetzt). */
export const getLocale = cache(async () => parseLocale((await cookies()).get(LOCALE_COOKIE)?.value));

/** Übersetzungsfunktion für Server-Komponenten und Server-Aktionen. */
export const getT = cache(async () => makeT(await getLocale()));
