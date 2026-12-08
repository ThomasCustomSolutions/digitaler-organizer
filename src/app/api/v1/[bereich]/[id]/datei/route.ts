import { db } from "@/lib/db";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import { handler, json, requireApi, requirePerm, ApiError } from "@/server/api/core";
import { resourceOf } from "@/server/api/resources";
import { uploadNewVersion } from "@/server/documents";
import { checkFiles } from "@/lib/file-types";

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
      "X-Document-Version": String(doc.version),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});

// POST /api/v1/dokumente/{id}/datei: neue Version hochladen (multipart/form-data, Feld „file“).
// Name, Ordner, Freigaben und Verknüpfungen bleiben, die bisherige Fassung kommt in den Verlauf.
export const POST = handler<{ bereich: string; id: string }>(async (ctx, req, { bereich, id }) => {
  if (bereich !== "dokumente") throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  requireApi(ctx, "dokumente", "schreiben");
  requirePerm(ctx, "dokumente.sehen");
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data"))
    throw new ApiError(415, "upload_required", ctx.tr("Neue Version bitte als Datei hochladen (multipart/form-data, Feld „file“)."));
  const form = await req.formData();
  const file = [...form.getAll("file"), ...form.getAll("files")].find((f): f is File => f instanceof File && f.size > 0);
  if (!file) throw new ApiError(422, "validation", ctx.tr("Bitte eine Datei auswählen."), "file");
  const err = checkFiles([file], ctx.tr);
  if (err) throw new ApiError(422, "validation", err, "file");
  const res = await uploadNewVersion(ctx.actor, id, { name: file.name, data: Buffer.from(await file.arrayBuffer()) }, ctx.userName);
  if (!res.ok) {
    if (res.reason === "type") throw new ApiError(422, "validation", ctx.tr("Dateityp nicht erlaubt."), "file");
    const visible = await db.document.count({ where: { AND: [{ id }, canSeeDocument(ctx.actor)] } });
    if (!visible) throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
    throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
  }
  return json({ data: await resourceOf(ctx, "dokumente").get(ctx, id) }, 201);
});
