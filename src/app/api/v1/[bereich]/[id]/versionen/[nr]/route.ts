import { db } from "@/lib/db";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import { handler, requireApi, ApiError } from "@/server/api/core";

// GET /api/v1/dokumente/{id}/versionen/{nr}: Inhalt einer älteren Fassung herunterladen
export const GET = handler<{ bereich: string; id: string; nr: string }>(async (ctx, _req, { bereich, id, nr }) => {
  const notFound = () => new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  if (bereich !== "dokumente") throw notFound();
  requireApi(ctx, "dokumente", "lesen");
  const doc = await db.document.count({ where: { AND: [{ id }, canSeeDocument(ctx.actor)] } });
  const v = doc ? await db.documentVersion.findFirst({ where: { documentId: id, version: Number(nr) || -1 }, select: { id: true, name: true, mimeType: true, storageKey: true } }) : null;
  const data = v && (await storage.getVersion(v.storageKey, v.id));
  if (!v || !data) throw notFound();
  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(v.name)}`,
      "X-Content-Type": v.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});
