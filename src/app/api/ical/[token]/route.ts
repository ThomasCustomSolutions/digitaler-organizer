import { calendarFeed } from "@/server/ical";

export const dynamic = "force-dynamic";

/** Kalender-Abo: /api/ical/<token>.ics (Token aus den Einstellungen, ohne Anmeldung abrufbar). */
export async function GET(req: Request, { params }: RouteContext<"/api/ical/[token]">) {
  const token = (await params).token.replace(/\.ics$/, "");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new Response("Nicht gefunden", { status: 404 });
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const ics = await calendarFeed(token, `${proto}://${host}`);
  if (!ics) return new Response("Nicht gefunden", { status: 404 });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="organizer.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
