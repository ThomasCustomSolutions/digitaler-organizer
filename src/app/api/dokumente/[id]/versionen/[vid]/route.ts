import { db } from "@/lib/db";
import { getActor } from "@/lib/session";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";

// Ältere Fassung eines Dokuments herunterladen (wer das Dokument sehen darf, sieht auch den Verlauf).
export async function GET(_request: Request, { params }: RouteContext<"/api/dokumente/[id]/versionen/[vid]">) {
  const actor = await getActor();
  if (!actor) return new Response("Nicht angemeldet", { status: 401 });
  const { id, vid } = await params;
  const doc = await db.document.count({ where: { AND: [{ id }, canSeeDocument(actor)] } });
  if (!doc) return new Response("Nicht gefunden", { status: 404 });
  const v = await db.documentVersion.findFirst({ where: { id: vid, documentId: id }, select: { id: true, name: true, version: true, storageKey: true } });
  const data = v && (await storage.getVersion(v.storageKey, v.id));
  if (!v || !data) return new Response("Nicht gefunden", { status: 404 });
  // Dateiname mit Versionsnummer, damit sie sich nicht mit der aktuellen Fassung verwechseln lässt
  const dot = v.name.lastIndexOf(".");
  const name = dot > 0 ? `${v.name.slice(0, dot)} (Version ${v.version})${v.name.slice(dot)}` : `${v.name} (Version ${v.version})`;
  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0",
    },
  });
}
