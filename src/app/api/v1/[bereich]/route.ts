import { handler, json, pageParams, readJson, requireApi, ApiError } from "@/server/api/core";
import { coerce, resourceOf, uploadDocuments } from "@/server/api/resources";

// GET /api/v1/{bereich}: auflisten (Suche, Filter, Seiten)
export const GET = handler<{ bereich: string }>(async (ctx, req, { bereich }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "lesen");
  const q = new URL(req.url).searchParams;
  const p = pageParams(q);
  const { items, total } = await r.list(ctx, q, { skip: p.skip, take: p.take });
  return json({ data: items, page: p.page, pageSize: p.pageSize, total });
});

// POST /api/v1/{bereich}: anlegen (Dokumente: Datei-Upload)
export const POST = handler<{ bereich: string }>(async (ctx, req, { bereich }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "schreiben");
  if (r.upload) {
    if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data"))
      throw new ApiError(415, "upload_required", ctx.tr("Neue Dokumente bitte als Datei hochladen (multipart/form-data, Feld „files“)."));
    return json({ data: await uploadDocuments(ctx, await req.formData()) }, 201);
  }
  const body = await readJson(req, ctx.tr);
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new ApiError(400, "invalid_body", ctx.tr("Erwartet wird ein JSON-Objekt. Für viele Einträge auf einmal /import nutzen."));
  const input = coerce(r.fields, body as Record<string, unknown>);
  delete input.id;
  return json({ data: await r.create(ctx, input) }, 201);
});
