import { db } from "@/lib/db";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import { handler, requireApi, ApiError } from "@/server/api/core";

// GET /api/v1/dokumente/{id}/datei: Dateiinhalt herunterladen
export const GET = handler<{ bereich: string; id: string }>(async (ctx, _req, { bereich, id }) => {
  if (bereich !== "dokumente") throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  requireApi(ctx, "dokumente", "lesen");
  const doc = await db.document.findFirst({ where: { AND: [{ id }, canSeeDocument(ctx.actor)] } });
  const data = doc && (await storage.get(doc.storageKey, doc.id));
  if (!doc || !data) throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "X-Content-Type": doc.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});
