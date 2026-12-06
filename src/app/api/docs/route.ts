import { makeT } from "@/lib/i18n";
import { localeOf } from "@/server/api/url";

// Swagger UI (Bibliothek vom CDN jsDelivr, fest auf eine Version gepinnt)
const V = "5.36.0";

export function GET(req: Request) {
  const locale = localeOf(req);
  const tr = makeT(locale);
  const html = `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${tr("API-Dokumentation")} · Organizer</title>
<link rel="icon" href="/icon.png">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@${V}/swagger-ui.css">
<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  .bar { display: flex; gap: 1rem; align-items: center; padding: .75rem 1.25rem; background: #0f172a; color: #fff; font-size: 14px; }
  .bar a { color: #93c5fd; text-decoration: none; }
  .bar a:hover { text-decoration: underline; }
  .bar .sp { flex: 1; }
  .swagger-ui .topbar { display: none; }
</style>
</head>
<body>
<div class="bar">
  <strong>${tr("Digitaler Organizer – REST-API")}</strong>
  <span class="sp"></span>
  <a href="/einstellungen?bereich=daten">${tr("API-Schlüssel verwalten")}</a>
  <a href="/api/v1/openapi.json?lang=${locale}">openapi.json</a>
  <a href="?lang=${locale === "de" ? "en" : "de"}">${locale === "de" ? "English" : "Deutsch"}</a>
</div>
<div id="ui"></div>
<script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@${V}/swagger-ui-bundle.js" crossorigin></script>
<script>
  window.ui = SwaggerUIBundle({
    url: "/api/v1/openapi.json?lang=${locale}",
    dom_id: "#ui",
    deepLinking: true,
    persistAuthorization: true,
    tryItOutEnabled: false,
    docExpansion: "list",
    defaultModelsExpandDepth: 0,
  });
</script>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
