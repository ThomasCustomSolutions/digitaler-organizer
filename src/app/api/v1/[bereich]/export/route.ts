import { handler, requireApi } from "@/server/api/core";
import { resourceOf } from "@/server/api/resources";
import { exportResponse } from "@/server/api/exchange";

// GET /api/v1/{bereich}/export?format=csv|json: alles auf einmal (gleiche Filter wie die Liste)
export const GET = handler<{ bereich: string }>(async (ctx, req, { bereich }) => {
  const r = resourceOf(ctx, bereich);
  requireApi(ctx, r.area, "lesen");
  return exportResponse(ctx, r, new URL(req.url).searchParams);
});
