import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { canSee } from "@/server/access";
import { storage } from "@/server/storage";

// Liefert eine Datei aus, nur wenn der Nutzer sie sehen darf.
export async function GET(request: Request, { params }: RouteContext<"/api/dokumente/[id]">) {
  const session = await getSession();
  if (!session) return new Response("Nicht angemeldet", { status: 401 });
  if (session.user.role === "guest") return new Response("Kein Zugriff", { status: 403 });
  const { id } = await params;

  const doc = await db.document.findFirst({ where: { id, ...canSee(session.user.id) } });
  if (!doc) return new Response("Nicht gefunden", { status: 404 });

  const data = await storage.get(doc.storageKey, doc.id);
  if (!data) return new Response("Datei fehlt", { status: 404 });

  const download = new URL(request.url).searchParams.has("download");
  // Nur sichere Typen im Browser anzeigen, alles andere herunterladen
  const inlineSafe = /^(image\/(png|jpe?g|gif|webp)|application\/pdf|text\/plain)$/.test(doc.mimeType);
  const disposition = download || !inlineSafe ? "attachment" : "inline";

  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": inlineSafe ? doc.mimeType : "application/octet-stream",
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0",
    },
  });
}
