import { db } from "@/lib/db";
import { getActor } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { singleEventIcs } from "@/server/ical";

export const dynamic = "force-dynamic";

/** Einzelner Termin als .ics-Datei, nur für Nutzer, die ihn sehen dürfen. */
export async function GET(req: Request, { params }: RouteContext<"/api/kalender/[id]/ics">) {
  const actor = await getActor();
  if (!actor) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;
  const e = await db.event.findFirst({ where: { AND: [{ id }, canSeeEvent(actor)] } });
  if (!e) return new Response("Nicht gefunden", { status: 404 });
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const name = (e.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "termin").slice(0, 60);
  return new Response(singleEventIcs(e, `${proto}://${host}`), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="termin.ics"; filename*=UTF-8''${encodeURIComponent(name)}.ics`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0",
    },
  });
}
