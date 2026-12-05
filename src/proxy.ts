import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Schneller Vorab-Check: ohne Session-Cookie direkt zur Anmeldung.
// Die eigentliche Prüfung passiert serverseitig in jeder Seite und Aktion.
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|oeffentlich|setup|passwort-vergessen|passwort-neu|api/auth|api/cron|api/ical|api/v1|api/docs|icon.png|_next|manifest.webmanifest|sw.js|icons|offline.html|favicon.ico|robots.txt).*)",
  ],
};
