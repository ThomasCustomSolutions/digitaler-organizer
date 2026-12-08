import { db } from "@/lib/db";
import { canSeeDocument } from "@/server/access";
import { handler, json, requireApi, ApiError } from "@/server/api/core";
import { listVersions } from "@/server/documents";

// GET /api/v1/dokumente/{id}/versionen: ältere Fassungen (neueste zuerst, höchstens 10)
export const GET = handler<{ bereich: string; id: string }>(async (ctx, _req, { bereich, id }) => {
  if (bereich !== "dokumente") throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  requireApi(ctx, "dokumente", "lesen");
  const doc = await db.document.findFirst({ where: { AND: [{ id }, canSeeDocument(ctx.actor)] }, select: { id: true, version: true } });
  if (!doc) throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  const versions = await listVersions(id);
  return json({
    current: doc.version,
    data: versions.map((v) => ({
      version: v.version,
      name: v.name,
      mimeType: v.mimeType,
      size: v.size,
      uploadedAt: v.uploadedAt.toISOString(),
      uploadedBy: v.uploadedBy,
      replacedAt: v.createdAt.toISOString(),
      downloadUrl: `/api/v1/dokumente/${id}/versionen/${v.version}`,
    })),
  });
});
