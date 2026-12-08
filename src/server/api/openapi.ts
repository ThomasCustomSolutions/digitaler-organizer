import "server-only";
import type { Tr } from "@/lib/i18n";
import { MAX_UPLOAD_MB, ALLOWED_HINT } from "@/lib/file-types";
import { RATE_LIMIT } from "./core";
import { MAX_IMPORT_ROWS } from "./exchange";
import { RESOURCES, type Field, type Resource } from "./resources";

/**
 * OpenAPI-3.1-Beschreibung, erzeugt aus den Felddefinitionen der Bereiche
 * (src/server/api/resources.ts). Dadurch passt die Doku immer zum Code.
 */
export function openApiSpec(tr: Tr, serverUrl: string) {
  const prop = (f: Field) => ({
    ...(f.type === "array" ? { type: "array", items: { type: "string" } } : { type: f.required ? f.type : [f.type, "null"] }),
    ...(f.format && { format: f.format }),
    ...(f.enum && { enum: f.enum }),
    ...(f.readOnly && { readOnly: true }),
    ...(f.writeOnly && { writeOnly: true, deprecated: true }),
    description: tr(f.description),
  });
  const schema = (r: Resource) => ({
    type: "object",
    required: r.fields.filter((f) => f.required).map((f) => f.name),
    properties: Object.fromEntries(r.fields.map((f) => [f.name, prop(f)])),
  });
  const name = (r: Resource) => r.key[0].toUpperCase() + r.key.slice(1);
  const ref = (r: Resource) => ({ $ref: `#/components/schemas/${name(r)}` });
  const err = (d: string) => ({ description: tr(d), content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } });
  const errors = {
    401: err("Kein oder ungültiger API-Schlüssel"),
    403: err("Kein API-Recht für diesen Bereich oder keine Datenberechtigung"),
    429: err("Zu viele Anfragen"),
  };
  const idParam = { name: "id", in: "path", required: true, schema: { type: "string" } };
  const tag = (r: Resource) => [tr(r.title)];

  const paths: Record<string, unknown> = {
    "/ich": {
      get: {
        tags: [tr("Allgemein")],
        summary: tr("Wer bin ich und welche API-Rechte habe ich?"),
        responses: { 200: { description: "OK" }, ...errors },
      },
    },
  };

  for (const r of RESOURCES) {
    const base = `/${r.key}`;
    const filters = r.filters.map((f) => ({
      name: f.name,
      in: "query",
      description: tr(f.description),
      schema: { type: "string", ...(f.enum && { enum: f.enum }), ...(f.format && { format: f.format }) },
    }));
    const writeBody = r.upload
      ? {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  files: { type: "array", items: { type: "string", format: "binary" } },
                  folder: { type: "string", description: tr("Ordner-Pfad, Ebenen mit / getrennt (z. B. Finanzen/2026). Fehlende Ordner werden angelegt.") },
                  tags: { type: "string", description: tr("Schlagworte, durch Komma getrennt") },
                },
              },
            },
          },
        }
      : { required: true, content: { "application/json": { schema: ref(r) } } };
    paths[base] = {
      get: {
        tags: tag(r),
        summary: tr("{area} auflisten", { area: tr(r.title) }),
        description: tr(r.description),
        parameters: [
          ...filters,
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "pageSize", in: "query", schema: { type: "integer", minimum: 1, maximum: 200, default: 50 } },
        ],
        responses: {
          200: {
            description: "OK",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { data: { type: "array", items: ref(r) }, page: { type: "integer" }, pageSize: { type: "integer" }, total: { type: "integer" } },
                },
              },
            },
          },
          ...errors,
        },
      },
      post: {
        tags: tag(r),
        summary: r.upload ? tr("Dateien hochladen ({allowed}, max. {mb} MB)", { allowed: tr(ALLOWED_HINT), mb: MAX_UPLOAD_MB }) : tr("{area}: neuen Eintrag anlegen", { area: tr(r.title) }),
        requestBody: writeBody,
        responses: { 201: { description: tr("Angelegt") }, 422: err("Pflichtfeld fehlt oder Wert ungültig"), ...errors },
      },
    };
    paths[`${base}/{id}`] = {
      parameters: [idParam],
      get: { tags: tag(r), summary: tr("Einen Eintrag lesen"), responses: { 200: { description: "OK", content: { "application/json": { schema: { type: "object", properties: { data: ref(r) } } } } }, 404: err("Nicht gefunden"), ...errors } },
      patch: {
        tags: tag(r),
        summary: tr("Eintrag ändern (nur mitgeschickte Felder)"),
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: schema(r).properties } } } },
        responses: { 200: { description: "OK" }, 404: err("Nicht gefunden"), 422: err("Pflichtfeld fehlt oder Wert ungültig"), ...errors },
      },
      delete: { tags: tag(r), summary: tr("Eintrag löschen"), responses: { 204: { description: tr("Gelöscht") }, 404: err("Nicht gefunden"), ...errors } },
    };
    paths[`${base}/export`] = {
      get: {
        tags: tag(r),
        summary: tr("Alles exportieren (JSON oder CSV für Excel)"),
        parameters: [{ name: "format", in: "query", schema: { type: "string", enum: ["json", "csv"], default: "json" } }, ...filters],
        responses: { 200: { description: tr("Datei zum Herunterladen"), content: { "application/json": {}, "text/csv": {} } }, ...errors },
      },
    };
    paths[`${base}/import`] = {
      post: {
        tags: tag(r),
        summary: tr("Viele Einträge importieren (max. {n})", { n: MAX_IMPORT_ROWS }),
        description: r.upload
          ? tr("Mehrere Dateien hochladen (Feld „files“) oder per CSV/JSON Namen, Ordner und Schlagworte vorhandener Dokumente ändern.")
          : tr("Zeilen mit bekannter id werden aktualisiert, alle anderen neu angelegt. Fehlerhafte Zeilen werden übersprungen und einzeln gemeldet. Spalten wie beim CSV-Export."),
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { type: "array", items: ref(r) } },
            "text/csv": { schema: { type: "string" } },
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: r.upload
                  ? { files: { type: "array", items: { type: "string", format: "binary" } }, file: { type: "string", format: "binary" } }
                  : { file: { type: "string", format: "binary", description: tr("CSV- oder JSON-Datei") } },
              },
            },
          },
        },
        responses: {
          200: {
            description: tr("Ergebnis je Zeile"),
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    created: { type: "integer" },
                    updated: { type: "integer" },
                    failed: { type: "integer" },
                    results: { type: "array", items: { type: "object", properties: { row: { type: "integer" }, id: { type: "string" }, status: { type: "string", enum: ["created", "updated", "error"] }, error: { type: "string" } } } },
                  },
                },
              },
            },
          },
          ...errors,
        },
      },
    };
    if (r.readOnly) {
      // Nur lesen: keine Schreib- und Import-Pfade dokumentieren
      const ops = (k: string) => paths[k] as Record<string, unknown>;
      delete ops(base).post;
      delete ops(`${base}/{id}`).patch;
      delete ops(`${base}/{id}`).delete;
      delete paths[`${base}/import`];
    }
    if (r.upload)
      paths[`${base}/{id}/datei`] = {
        parameters: [idParam],
        get: { tags: tag(r), summary: tr("Datei herunterladen"), responses: { 200: { description: tr("Dateiinhalt"), content: { "application/octet-stream": {} } }, 404: err("Nicht gefunden"), ...errors } },
        post: {
          tags: tag(r),
          summary: tr("Neue Version hochladen"),
          description: tr("Ersetzt die Datei. Name (bis auf die Dateiendung), Ordner, Freigaben und Verknüpfungen bleiben, die bisherige Fassung kommt in den Verlauf (höchstens 10). Erlaubt für alle, die das Dokument bearbeiten dürfen."),
          requestBody: {
            required: true,
            content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" } }, required: ["file"] } } },
          },
          responses: {
            201: { description: tr("Dokument mit neuer Versionsnummer"), content: { "application/json": { schema: { type: "object", properties: { data: ref(r) } } } } },
            404: err("Nicht gefunden"),
            422: err("Ungültige Datei"),
            ...errors,
          },
        },
      };
    if (r.upload) {
      paths[`${base}/{id}/versionen`] = {
        parameters: [idParam],
        get: {
          tags: tag(r),
          summary: tr("Versionsverlauf"),
          description: tr("Ältere Fassungen, neueste zuerst (höchstens 10). current = Nummer der aktuellen Fassung."),
          responses: {
            200: {
              description: tr("Verlauf"),
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      current: { type: "integer" },
                      data: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            version: { type: "integer" },
                            name: { type: "string" },
                            mimeType: { type: "string" },
                            size: { type: "integer" },
                            uploadedAt: { type: "string", format: "date-time" },
                            uploadedBy: { type: "string" },
                            replacedAt: { type: "string", format: "date-time" },
                            downloadUrl: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            404: err("Nicht gefunden"),
            ...errors,
          },
        },
      };
      paths[`${base}/{id}/versionen/{nr}`] = {
        parameters: [idParam, { name: "nr", in: "path", required: true, schema: { type: "integer" }, description: tr("Versionsnummer") }],
        get: { tags: tag(r), summary: tr("Ältere Version herunterladen"), responses: { 200: { description: tr("Dateiinhalt"), content: { "application/octet-stream": {} } }, 404: err("Nicht gefunden"), ...errors } },
      };
    }
  }

  return {
    openapi: "3.1.0",
    info: {
      title: tr("Digitaler Organizer – REST-API"),
      version: "1.0.0",
      description: [
        tr("Zugriff mit persönlichem API-Schlüssel aus den Einstellungen: Header „Authorization: Bearer org_…“ (oder „X-API-Key“)."),
        tr("Es gelten die Rechte des Nutzers: API-Recht je Bereich (vergibt der Admin) und zusätzlich die normalen Datenrechte. Schlüssel können auf Lesen beschränkt sein."),
        tr("Höchstens {n} Anfragen pro Minute und Schlüssel. Jede Änderung erscheint im Aktivitätsprotokoll.", { n: RATE_LIMIT }),
        tr("Zeitangaben im Format ISO 8601. Fehler kommen als JSON-Objekt „error“ mit code, message und field."),
      ].join("\n\n"),
    },
    servers: [{ url: `${serverUrl}/api/v1` }],
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: tr("API-Schlüssel aus den Einstellungen") } },
      schemas: {
        Error: {
          type: "object",
          properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, field: { type: "string" } } } },
        },
        ...Object.fromEntries(RESOURCES.map((r) => [name(r), schema(r)])),
      },
    },
    paths,
  };
}
