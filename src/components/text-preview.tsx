import { getT } from "@/server/i18n";
import { Markdown } from "@/components/markdown";
const MAX_BYTES = 200_000;
const MAX_ROWS = 200;

/** Erkennt Dateien, die sich als Text anzeigen lassen (auch wenn der Browser einen falschen Typ gemeldet hat). */
export function isTextFile(mimeType: string, name: string) {
  return (
    mimeType.startsWith("text/") ||
    /^application\/(json|xml|csv)$/.test(mimeType) ||
    /\.(txt|csv|tsv|md|json|log|xml|ini|ya?ml)$/i.test(name)
  );
}

export const isCsvFile = (mimeType: string, name: string) =>
  /(csv|tab-separated)/.test(mimeType) || /\.(csv|tsv)$/i.test(name);

/** Bytes als Text lesen: UTF-8, bei ungültigen Zeichen Windows-1252 (ältere Excel-Exporte). */
export function decodeText(bytes: Uint8Array) {
  const slice = bytes.subarray(0, MAX_BYTES);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(slice);
  } catch {
    text = new TextDecoder("windows-1252").decode(slice);
  }
  return { text: text.replace(/^﻿/, ""), truncated: bytes.byteLength > MAX_BYTES };
}

/** Einfacher CSV-Leser mit Anführungszeichen. Trennzeichen ; , oder Tab wird erkannt. */
function parseCsv(text: string) {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) endCell();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else cell += c;
  }
  if (cell || row.length) endRow();
  return rows.filter((r) => r.some((v) => v.trim()));
}

export async function TextPreview({
  text,
  csv,
  truncated,
  markdown = false,
}: {
  text: string;
  csv: boolean;
  truncated: boolean;
  /** Markdown formatiert anzeigen (Überschriften, Listen, Tabellen …) */
  markdown?: boolean;
}) {
  const tr = await getT();
  const rows = csv ? parseCsv(text) : null;
  return (
    <div className={markdown ? undefined : "max-h-[60vh] overflow-auto"}>
      {rows && rows.length > 0 ? (
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface-2">
            <tr>
              {rows[0].map((h, i) => (
                <th key={i} className="border-b border-border px-3 py-2 text-left font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((r, i) => (
              <tr key={i} className="border-b border-border last:border-0">
                {r.map((v, j) => (
                  <td key={j} className="px-3 py-1.5 whitespace-nowrap">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : markdown && text.trim() ? (
        <div className="p-5 text-sm sm:p-6 sm:text-base">
          <Markdown text={text} />
        </div>
      ) : (
        <pre className="p-4 font-mono text-sm break-words whitespace-pre-wrap">{text || tr("(leere Datei)")}</pre>
      )}
      {(truncated || (rows && rows.length >= MAX_ROWS)) && (
        <p className="border-t border-border px-4 py-2 text-xs text-muted">{tr("Vorschau gekürzt. Für alles bitte herunterladen.")}</p>
      )}
    </div>
  );
}
