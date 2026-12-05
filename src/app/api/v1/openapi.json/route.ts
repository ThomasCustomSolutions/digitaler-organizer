import { makeT } from "@/lib/i18n";
import { baseUrl, localeOf } from "@/server/api/url";
import { openApiSpec } from "@/server/api/openapi";

// Öffentlich: enthält nur die Beschreibung der Schnittstelle, keine Daten
export function GET(req: Request) {
  return Response.json(openApiSpec(makeT(localeOf(req)), baseUrl(req)), { headers: { "Cache-Control": "no-store" } });
}
