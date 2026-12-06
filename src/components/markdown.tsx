import type { ReactNode } from "react";

/**
 * Kleiner, sicherer Markdown-Leser für die Dokumentvorschau (z. B. Meeting-Protokolle).
 * Erzeugt React-Elemente statt HTML, daher kein eingeschleustes HTML/Script möglich.
 * Unterstützt: Überschriften, Absätze, Zeilenumbruch (zwei Leerzeichen oder \ am Ende),
 * Listen (auch nummeriert, verschachtelt und mit [ ]/[x]), Zitate, Codeblöcke, Trennlinien,
 * Tabellen sowie **fett**, *kursiv*, ~~durchgestrichen~~, `Code` und Links (nur http/https/mailto).
 */
export function Markdown({ text }: { text: string }) {
  return <div className="markdown">{blocks(text.replace(/\r\n?/g, "\n").split("\n"), "b")}</div>;
}

/** Ist die Datei Markdown (nach Typ oder Endung)? */
export const isMarkdownFile = (mimeType: string, name: string) => mimeType === "text/markdown" || /\.(md|markdown)$/i.test(name);

const HR = /^ {0,3}([-*_])( *\1){2,} *$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^ {0,3}(```|~~~)\s*([\w-]*)\s*$/;
const LIST = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^ {0,3}> ?(.*)$/;
const TABLE_SEP = /^ *\|? *:?-{2,}:? *(\| *:?-{2,}:? *)*\|? *$/;

function blocks(lines: string[], key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  const k = () => `${key}-${out.length}`;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    // Codeblock
    const fence = line.match(FENCE);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++;
      out.push(
        <pre key={k()}>
          <code>{body.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    if (HR.test(line)) {
      out.push(<hr key={k()} />);
      i++;
      continue;
    }
    const h = line.match(HEADING);
    if (h) {
      const Tag = `h${h[1].length}` as "h1";
      out.push(<Tag key={k()}>{inline(h[2], k())}</Tag>);
      i++;
      continue;
    }
    // Tabelle: Kopfzeile, Trennzeile, Zeilen
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : undefined));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      const tk = k();
      out.push(
        <div key={tk} className="markdown-table">
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} style={{ textAlign: align[j] }}>
                    {inline(c, `${tk}h${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {head.map((_, j) => (
                    <td key={j} style={{ textAlign: align[j] }}>
                      {inline(r[j] ?? "", `${tk}${ri}-${j}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].match(QUOTE)![1]);
      out.push(<blockquote key={k()}>{blocks(body, k())}</blockquote>);
      continue;
    }
    const li = line.match(LIST);
    if (li) {
      const [node, next] = list(lines, i, k());
      out.push(node);
      i = next;
      continue;
    }
    // Absatz bis zur nächsten Leerzeile oder einem anderen Block
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !HEADING.test(lines[i]) &&
      !FENCE.test(lines[i]) &&
      !HR.test(lines[i]) &&
      !QUOTE.test(lines[i]) &&
      !(para.length && LIST.test(lines[i]))
    )
      para.push(lines[i++]);
    out.push(<p key={k()}>{withBreaks(para, k())}</p>);
  }
  return out;
}

/** Liste ab Zeile `start`; tiefer eingerückte Zeilen bilden Unterlisten. */
function list(lines: string[], start: number, key: string): [ReactNode, number] {
  const first = lines[start].match(LIST)!;
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items: { text: string[]; children: string[] }[] = [];
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(LIST);
    if (m && m[1].length === indent && /\d/.test(m[2]) === ordered) {
      items.push({ text: [m[3]], children: [] });
      i++;
      continue;
    }
    if (!items.length) break;
    if (!line.trim()) {
      // Leerzeile: Liste geht weiter, wenn danach wieder ein Eintrag oder Eingerücktes folgt
      const nxt = lines[i + 1];
      if (nxt && (nxt.match(LIST)?.[1].length ?? -1) >= indent && LIST.test(nxt)) {
        i++;
        continue;
      }
      break;
    }
    const lead = line.match(/^ */)![0].length;
    if (lead > indent) {
      const cur = items[items.length - 1];
      if (m || cur.children.length) cur.children.push(line);
      else cur.text.push(line.trim());
      i++;
      continue;
    }
    break;
  }
  const Tag = ordered ? "ol" : "ul";
  const startNo = ordered ? parseInt(first[2], 10) : undefined;
  return [
    <Tag key={key} start={startNo !== 1 ? startNo : undefined}>
      {items.map((it, j) => {
        const task = it.text[0].match(/^\[( |x|X)\]\s+(.*)$/);
        const text = task ? [task[2], ...it.text.slice(1)] : it.text;
        const minIndent = Math.min(...it.children.filter((c) => c.trim()).map((c) => c.match(/^ */)![0].length));
        return (
          <li key={j} className={task ? "task" : undefined}>
            {task && <input type="checkbox" checked={task[1] !== " "} readOnly disabled aria-label={task[1] !== " " ? "✓" : "○"} />}
            {withBreaks(text, `${key}-${j}`)}
            {it.children.length > 0 && blocks(it.children.map((c) => c.slice(minIndent)), `${key}-${j}c`)}
          </li>
        );
      })}
    </Tag>,
    i,
  ];
}

function cells(row: string) {
  let r = row.trim();
  if (r.startsWith("|")) r = r.slice(1);
  if (r.endsWith("|") && !r.endsWith("\\|")) r = r.slice(0, -1);
  return r.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

/** Zeilen eines Absatzes; harter Umbruch bei zwei Leerzeichen oder \ am Zeilenende. */
function withBreaks(lines: string[], key: string): ReactNode[] {
  const out: ReactNode[] = [];
  lines.forEach((l, j) => {
    const hard = / {2,}$/.test(l) || /\\$/.test(l);
    const clean = l.replace(/\\$/, "").trim();
    out.push(...inline(clean, `${key}l${j}`));
    if (j < lines.length - 1) out.push(hard ? <br key={`${key}br${j}`} /> : " ");
  });
  return out;
}

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

/** Inline-Formatierung: Code, Links, fett, kursiv, durchgestrichen, Autolinks. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`+)([\s\S]*?[^`])\1(?!`)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\*([^*\s][\s\S]*?)\*|(?<![\w])_([^_\s][\s\S]*?)_(?![\w])|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?"'])|\\([\\`*_{}[\]()#+\-.!|~>])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}i${n++}`;
    if (m[2] !== undefined) out.push(<code key={k}>{m[2].trim()}</code>);
    else if (m[3] !== undefined)
      out.push(
        SAFE_URL.test(m[4]) ? (
          <a key={k} href={m[4]} target="_blank" rel="noreferrer noopener">
            {inline(m[3], k)}
          </a>
        ) : (
          <span key={k}>{inline(m[3], k)}</span>
        ),
      );
    else if (m[5] !== undefined || m[6] !== undefined) out.push(<strong key={k}>{inline(m[5] ?? m[6], k)}</strong>);
    else if (m[7] !== undefined) out.push(<del key={k}>{inline(m[7], k)}</del>);
    else if (m[8] !== undefined || m[9] !== undefined) out.push(<em key={k}>{inline(m[8] ?? m[9], k)}</em>);
    else if (m[10] !== undefined)
      out.push(
        <a key={k} href={m[10]} target="_blank" rel="noreferrer noopener">
          {m[10]}
        </a>,
      );
    else if (m[11] !== undefined) out.push(m[11]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
