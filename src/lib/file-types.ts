/**
 * Erlaubte Dateitypen für Dokumente: PDF, Text, Office (Microsoft und OpenDocument) und Bilder.
 * Der gespeicherte MIME-Typ wird aus der Endung bestimmt, nicht aus der Angabe des Browsers.
 * Makro-Dateien (.docm, .xlsm, …) und SVG sind bewusst nicht erlaubt.
 */
export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  rtf: "application/rtf",
  doc: "application/msword",
  dot: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  dotx: "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
  xls: "application/vnd.ms-excel",
  xlt: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xltx: "application/vnd.openxmlformats-officedocument.spreadsheetml.template",
  ppt: "application/vnd.ms-powerpoint",
  pot: "application/vnd.ms-powerpoint",
  pps: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  potx: "application/vnd.openxmlformats-officedocument.presentationml.template",
  ppsx: "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
};

/** Für <input type="file" accept="…"> */
export const ACCEPT = Object.keys(FILE_TYPES)
  .map((e) => `.${e}`)
  .join(",");

export const ALLOWED_HINT = "PDF, Text, Word, Excel, PowerPoint, OpenDocument und Bilder";

export const MAX_UPLOAD_MB = 20;

export function extensionOf(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

/** MIME-Typ einer erlaubten Datei, sonst null. */
export function allowedMimeType(name: string): string | null {
  return FILE_TYPES[extensionOf(name)] ?? null;
}

/** Fehlertext für eine Dateiliste, oder null wenn alles passt (auch im Browser nutzbar). */
export function checkFiles(
  files: { name: string; size: number }[],
  tr: (k: string, v?: Record<string, string | number>) => string = (k, v) => k.replace(/\{(\w+)\}/g, (_, x) => String(v?.[x] ?? "")),
): string | null {
  const bad = files.find((f) => !allowedMimeType(f.name));
  if (bad) return tr("„{name}“ hat einen nicht erlaubten Dateityp. Erlaubt sind {allowed}.", { name: bad.name, allowed: tr(ALLOWED_HINT) });
  const big = files.find((f) => f.size > MAX_UPLOAD_MB * 1024 * 1024);
  if (big) return tr("„{name}“ ist größer als {mb} MB.", { name: big.name, mb: MAX_UPLOAD_MB });
  return null;
}
