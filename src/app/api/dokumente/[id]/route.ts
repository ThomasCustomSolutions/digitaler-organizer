import { db } from "@/lib/db";
import { getActor } from "@/lib/session";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import { isTextFile } from "@/components/text-preview";

// Liefert eine Datei aus, nur wenn der Nutzer sie sehen darf.
export async function GET(request: Request, { params }: RouteContext<"/api/dokumente/[id]">) {
  const actor = await getActor();
  if (!actor) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;

  const doc = await db.document.findFirst({ where: { AND: [{ id }, canSeeDocument(actor)] } });
  if (!doc) return new Response("Nicht gefunden", { status: 404 });

  const data = await storage.get(doc.storageKey, doc.id);
  if (!data) return new Response("Datei fehlt", { status: 404 });

  const download = new URL(request.url).searchParams.has("download");
  // Nur sichere Typen im Browser anzeigen, alles andere herunterladen
  // Textdateien (auch CSV, Markdown) immer als reiner Text ausliefern, nie als HTML
  const asText = isTextFile(doc.mimeType, doc.name);
  const inlineSafe = asText || /^(image\/(png|jpe?g|gif|webp)|application\/pdf)$/.test(doc.mimeType);
  const disposition = download || !inlineSafe ? "attachment" : "inline";

  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": asText ? "text/plain; charset=utf-8" : inlineSafe ? doc.mimeType : "application/octet-stream",
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0",
    },
  });
}
