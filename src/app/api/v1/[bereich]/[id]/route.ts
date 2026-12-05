import { handler, json, readJson, requireApi, ApiError } from "@/server/api/core";
import { coerce, resourceOf } from "@/server/api/resources";

type P = { bereich: string; id: string };

export const GET = handler<P>(async (ctx, _req, { bereich, id }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "lesen");
  const item = await r.get(ctx, id);
  if (!item) throw new ApiError(404, "not_found", ctx.tr("Nicht gefunden oder keine Berechtigung."));
  return json({ data: item });
});

// PATCH: nur die mitgeschickten Felder ändern
const patch = handler<P>(async (ctx, req, { bereich, id }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "schreiben");
  const body = await readJson(req, ctx.tr);
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new ApiError(400, "invalid_body", ctx.tr("Erwartet wird ein JSON-Objekt."));
  const input = coerce(r.fields, body as Record<string, unknown>);
  delete input.id;
  return json({ data: await r.update(ctx, id, input) });
});
export const PATCH = patch;
export const PUT = patch;

export const DELETE = handler<P>(async (ctx, _req, { bereich, id }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "schreiben");
  await r.remove(ctx, id);
  return new Response(null, { status: 204 });
});
