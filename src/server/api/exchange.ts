import "server-only";
import { logActivity, type Area } from "@/server/activity";
import { ApiError, readJson, type ApiCtx } from "./core";
import { parseCsv, toCsv } from "./csv";
import { coerce, columnsOf, uploadDocuments, type Resource } from "./resources";

/** Massen-Export und -Import je Bereich (JSON oder CSV). */

export const MAX_IMPORT_ROWS = 1000;
const MAX_EXPORT_ROWS = 10000;

const logArea = (r: Resource): Area => (r.area === "raeume" ? "kalender" : r.area);

export async function exportResponse(ctx: ApiCtx, r: Resource, q: URLSearchParams) {
  const fmt = q.get("format") === "csv" ? "csv" : "json";
  const { items, total } = await r.list(ctx, q, { skip: 0, take: MAX_EXPORT_ROWS });
  await logActivity({ actor: ctx.actor, action: "exportiert", area: logArea(r), title: `${r.title}: ${items.length} (${fmt.toUpperCase()})` });
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${r.key}-${stamp}.${fmt}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
    "X-Total-Count": String(total),
  };
  if (fmt === "csv") return new Response(toCsv(columnsOf(r), items), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  return Response.json({ area: r.key, exportedAt: new Date().toISOString(), count: items.length, data: items }, { headers });
}

type RowResult = { row: number; id?: string; status: "created" | "updated" | "error"; error?: string; field?: string };

/** Zeilen aus dem Request: JSON (Array, {data:[…]} oder {items:[…]}), CSV oder hochgeladene Datei (Feld „file“). */
async function readRows(ctx: ApiCtx, req: Request): Promise<Record<string, unknown>[] | FormData> {
  const type = req.headers.get("content-type") ?? "";
  let text: string | null = null;
  let isCsv = /text\/csv|text\/plain|application\/vnd\.ms-excel/.test(type);
  if (type.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return form; // Dokumente: Dateien hochladen
    text = await file.text();
    isCsv = !/\.json$/i.test(file.name) && !text.trimStart().startsWith("[") && !text.trimStart().startsWith("{");
  }
  if (isCsv) return parseCsv(text ?? (await req.text()));
  const body = text !== null ? safeJson(ctx, text) : await readJson(req, ctx.tr);
  const rows = Array.isArray(body) ? body : (body as { data?: unknown; items?: unknown })?.data ?? (body as { items?: unknown })?.items;
  if (!Array.isArray(rows)) throw new ApiError(400, "invalid_body", ctx.tr("Erwartet wird eine Liste von Einträgen (JSON-Array) oder CSV."));
  return rows.filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
}

function safeJson(ctx: ApiCtx, text: string) {
  try {
    return JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    throw new ApiError(400, "invalid_json", ctx.tr("Der Inhalt ist kein gültiges JSON."));
  }
}

/**
 * Import: Zeilen mit bekannter ID werden aktualisiert, alle anderen neu angelegt.
 * Fehlerhafte Zeilen werden übersprungen und einzeln gemeldet, der Rest wird übernommen.
 */
export async function importRows(ctx: ApiCtx, r: Resource, req: Request) {
  if (r.readOnly) throw new ApiError(405, "read_only", ctx.tr("Dieser Bereich ist nur lesbar."));
  const rows = await readRows(ctx, req);
  if (rows instanceof FormData) {
    if (!r.upload) throw new ApiError(400, "invalid_body", ctx.tr("Bitte eine CSV- oder JSON-Datei im Feld „file“ schicken."));
    const created = await uploadDocuments(ctx, rows);
    await logActivity({ actor: ctx.actor, action: "importiert", area: logArea(r), title: `${r.title}: ${created.length}` });
    return { created: created.length, updated: 0, failed: 0, results: created.map((d, i) => ({ row: i + 1, id: d.id, status: "created" })) };
  }
  if (rows.length > MAX_IMPORT_ROWS)
    throw new ApiError(413, "too_many_rows", ctx.tr("Höchstens {n} Zeilen pro Import.", { n: MAX_IMPORT_ROWS }));

  const results: RowResult[] = [];
  for (const [i, raw] of rows.entries()) {
    const input = coerce(r.fields, raw);
    // listName ist bei Aufgaben beschreibend (readOnly nicht gesetzt), id nur zum Abgleich
    const id = typeof input.id === "string" ? input.id : null;
    delete input.id;
    try {
      if (id && (await r.get(ctx, id))) {
        await r.update(ctx, id, input);
        results.push({ row: i + 1, id, status: "updated" });
      } else {
        if (r.upload) throw new ApiError(422, "validation", ctx.tr("Neue Dokumente bitte als Datei hochladen (multipart/form-data, Feld „files“)."));
        const created = await r.create(ctx, input);
        results.push({ row: i + 1, id: String(created.id), status: "created" });
      }
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      results.push({ row: i + 1, ...(id && { id }), status: "error", error: e.message, ...(e.field && { field: e.field }) });
    }
  }
  const count = (s: RowResult["status"]) => results.filter((x) => x.status === s).length;
  const summary = { created: count("created"), updated: count("updated"), failed: count("error") };
  await logActivity({
    actor: ctx.actor,
    action: "importiert",
    area: logArea(r),
    title: `${r.title}: ${summary.created} neu, ${summary.updated} geändert, ${summary.failed} Fehler`,
  });
  return { ...summary, results };
}
