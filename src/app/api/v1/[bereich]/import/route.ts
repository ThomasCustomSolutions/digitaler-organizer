import { handler, json, requireApi } from "@/server/api/core";
import { resourceOf } from "@/server/api/resources";
import { importRows } from "@/server/api/exchange";

// POST /api/v1/{bereich}/import: viele Einträge auf einmal (JSON-Array, CSV oder Datei)
export const POST = handler<{ bereich: string }>(async (ctx, req, { bereich }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "schreiben");
  return json(await importRows(ctx, r, req));
});
