import "server-only";

/** CSV für Excel: Semikolon, UTF-8 mit BOM, Felder bei Bedarf in Anführungszeichen. */
export function toCsv(columns: string[], rows: Record<string, unknown>[], sep = ";") {
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return "";
    let s = Array.isArray(v) ? v.join(", ") : v instanceof Date ? v.toISOString() : String(v);
    // Schutz vor Formel-Ausführung in Excel (=, +, -, @ am Anfang), Zahlen/Datumswerte bleiben unberührt
    if (/^[=@]/.test(s) || /^[+\-](?![\d\s(])/.test(s)) s = `'${s}`;
    return /[";\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(sep), ...rows.map((r) => columns.map((c) => cell(r[c])).join(sep))];
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/** CSV einlesen. Trennzeichen (; , Tab) wird aus der Kopfzeile erkannt. Liefert Zeilen als Objekte. */
export function parseCsv(text: string): Record<string, string>[] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const sep = [";", "\t", ","].map((s) => [s, firstLine.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur === "") quoted = true;
    else if (ch === sep) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur !== "" || row.length) {
    row.push(cur);
    rows.push(row);
  }
  const [header, ...data] = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  // Von uns beim Export vorangestelltes ' (Formel-Schutz) wieder entfernen
  return data.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").replace(/^'(?=[=@+\-])/, "")])));
}
