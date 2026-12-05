import "server-only";
import { parseLocale } from "@/lib/i18n";

/** Basisadresse der App aus der Anfrage (hinter Render/Proxy über X-Forwarded-*). */
export function baseUrl(req: Request) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function localeOf(req: Request) {
  const q = new URL(req.url).searchParams.get("lang");
  const cookie = /(?:^|;\s*)lang=(\w+)/.exec(req.headers.get("cookie") ?? "")?.[1];
  return parseLocale(q ?? cookie);
}

