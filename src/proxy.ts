import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { isLegacyTheme, parseTheme, THEME_COOKIE } from "@/lib/theme";

// Schneller Vorab-Check: ohne Session-Cookie direkt zur Anmeldung.
// Die eigentliche Prüfung passiert serverseitig in jeder Seite und Aktion.
export function proxy(request: NextRequest) {
  const res = getSessionCookie(request)
    ? NextResponse.next()
    : NextResponse.redirect(new URL("/login", request.url));
  // Alte Theme-Namen im Cookie einmalig auf den neuen Namen umschreiben
  // („cockpit“ → „linovation“, „augenkrebs“ → Standard).
  const theme = request.cookies.get(THEME_COOKIE)?.value;
  if (isLegacyTheme(theme)) {
    res.cookies.set(THEME_COOKIE, parseTheme(theme), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return res;
}

export const config = {
  matcher: [
    "/((?!login|oeffentlich|setup|passwort-vergessen|passwort-neu|willkommen|api/auth|api/cron|api/ical|api/v1|api/docs|icon.png|_next|manifest.webmanifest|sw.js|icons|offline.html|favicon.ico|robots.txt).*)",
  ],
};
