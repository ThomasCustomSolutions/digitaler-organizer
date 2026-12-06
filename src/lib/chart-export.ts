/**
 * Export von Auswertungen im Browser: CSV (für Excel) und Bild (PNG).
 *
 * Das Bild wird nicht als Bildschirmfoto erzeugt, sondern aus den Daten neu auf ein
 * Canvas gezeichnet. So sieht es unabhängig von Bildschirmbreite und geöffneten
 * Tabellen immer gleich aus und nutzt die Farben des aktuellen Themes.
 */

export type ExportSpec = {
  title: string;
  subtitle?: string;
  kind: "tabelle" | "balken" | "torte" | "linie";
  /** Spaltenköpfe: erste Spalte = Gruppe, danach je Reihe ein Wert */
  head: string[];
  rows: { label: string; values: number[]; /** kurze Achsenbeschriftung (Linie) */ short?: string }[];
  /** Werte formatieren (Zahl oder Größe) */
  format: (v: number) => string;
  /** Zeile unter der Tabelle, z. B. „Gesamt: 12“ */
  footer?: string;
  notes?: string[];
  /** Fußzeile mit Datum, z. B. „Organizer · 6.12.2026“ */
  stamp?: string;
  /** Anteil in % als eigene Spalte (Tabelle, CSV) */
  share?: boolean;
  shareLabel?: string;
  /** Beschriftung für zusammengefasste kleine Gruppen (Torte) */
  otherLabel?: string;
  /** Sprachkürzel für Zahlen, z. B. de-DE */
  intl?: string;
};

export const MAX_SLICES = 8;

/** Mehr als 8 Gruppen: die kleinsten zu „Sonstige“ zusammenfassen (Torte) */
export function foldRows<T extends { label: string; value: number }>(rows: T[], other: string): { label: string; value: number; folded?: number }[] {
  if (rows.length <= MAX_SLICES) return rows;
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const rest = sorted.slice(MAX_SLICES - 1);
  return [...sorted.slice(0, MAX_SLICES - 1), { label: other, value: rest.reduce((s, r) => s + r.value, 0), folded: rest.length }];
}

export const percent = (v: number, total: number, intl: string) =>
  total ? `${(Math.round((v / total) * 1000) / 10).toLocaleString(intl, { maximumFractionDigits: 1 })} %` : "–";

/** Dateiname aus dem Titel: „Aufgaben nach Status“ → aufgaben-nach-status-2026-12-06 */
export function fileName(title: string, ext: string) {
  const base =
    title
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "auswertung";
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `${base}-${day}.${ext}`;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Zelle für CSV: Semikolon/Anführungszeichen maskieren, Formeln entschärfen */
function cell(v: string | number) {
  if (typeof v === "number") return String(v).replace(".", ",");
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV wie Excel sie in Deutschland erwartet: Semikolon, Dezimalkomma, UTF-8 mit BOM
 * (sonst zeigt Excel Umlaute falsch). Werte bleiben Rohzahlen (z. B. Bytes), damit
 * man damit rechnen kann.
 */
export function downloadCsv(spec: ExportSpec) {
  const total = spec.rows.reduce((s, r) => s + (r.values[0] ?? 0), 0);
  const head = [...spec.head, ...(spec.share ? [spec.shareLabel ?? "%"] : [])];
  const lines = [head.map(cell).join(";")];
  for (const r of spec.rows) {
    const share = spec.share ? [total ? Math.round(((r.values[0] ?? 0) / total) * 1000) / 10 : 0] : [];
    lines.push([r.label, ...r.values, ...share].map(cell).join(";"));
  }
  download(new Blob(["﻿" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }), fileName(spec.title, "csv"));
}

/* ---------- Bild ---------- */

type Colors = { bg: string; text: string; muted: string; border: string; soft: string; series: string[] };

function themeColors(): Colors {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, fb: string) => cs.getPropertyValue(n).trim() || fb;
  return {
    bg: v("--surface", "#ffffff"),
    text: v("--text", "#1b1f27"),
    muted: v("--muted", "#667085"),
    border: v("--border", "#e3e6eb"),
    soft: v("--surface-2", "#f1f3f6"),
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => v(`--chart-${i}`, "#257de0")),
  };
}

const W = 1200;
const PAD = 48;

function ellipsis(ctx: CanvasRenderingContext2D, s: string, max: number) {
  if (ctx.measureText(s).width <= max) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

/** Zeilenumbruch für lange Texte (Untertitel, Hinweise) */
function wrap(ctx: CanvasRenderingContext2D, s: string, max: number) {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function niceTicks(max: number) {
  for (let mag = 1; ; mag *= 10)
    for (const st of [1, 2, 5]) {
      const step = st * mag;
      const top = Math.max(step, Math.ceil(max / step) * step);
      if (top / step <= 4) return Array.from({ length: top / step + 1 }, (_, i) => i * step);
    }
}

/** Zeichnet die Auswertung und lädt sie als PNG herunter. */
export async function downloadPng(spec: ExportSpec) {
  const c = themeColors();
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const scale = 2;
  const canvas = document.createElement("canvas");
  const measure = canvas.getContext("2d")!;
  const f = (size: number, weight = 400) => `${weight} ${size}px ${font}`;

  // Höhe vorab bestimmen
  measure.font = f(16);
  const subLines = spec.subtitle ? wrap(measure, spec.subtitle, W - 2 * PAD) : [];
  measure.font = f(14);
  const noteLines = (spec.notes ?? []).flatMap((n) => wrap(measure, n, W - 2 * PAD));
  const headerH = PAD + 34 + subLines.length * 24 + 24;
  const n = spec.rows.length;
  const series = spec.head.length - 1;
  const bodyH =
    spec.kind === "tabelle"
      ? (n + 1) * 36 + 8
      : spec.kind === "balken"
        ? n * 36 + 8
        : spec.kind === "torte"
          ? Math.max(380, Math.min(n, MAX_SLICES) * 36 + 20)
          : 380 + (series > 1 ? 32 : 0);
  const footH = (spec.footer ? 36 : 0) + noteLines.length * 22 + 52;
  const H = headerH + bodyH + footH;

  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  // Kopf
  ctx.fillStyle = c.text;
  ctx.font = f(28, 600);
  ctx.fillText(ellipsis(ctx, spec.title, W - 2 * PAD), PAD, PAD + 24);
  ctx.font = f(16);
  ctx.fillStyle = c.muted;
  subLines.forEach((l, i) => ctx.fillText(l, PAD, PAD + 58 + i * 24));

  let y = headerH;
  const total = spec.rows.reduce((s, r) => s + (r.values[0] ?? 0), 0);

  if (spec.kind === "tabelle") {
    const cols = [...spec.head, ...(spec.share ? [spec.shareLabel ?? "%"] : [])];
    const firstW = W - 2 * PAD - (cols.length - 1) * 180;
    ctx.fillStyle = c.soft;
    ctx.fillRect(PAD, y, W - 2 * PAD, 36);
    ctx.font = f(15, 600);
    ctx.fillStyle = c.text;
    cols.forEach((h, i) => {
      ctx.textAlign = i ? "right" : "left";
      ctx.fillText(ellipsis(ctx, h, i ? 170 : firstW - 16), i ? PAD + firstW + i * 180 - 12 : PAD + 12, y + 24);
    });
    y += 36;
    ctx.font = f(15);
    spec.rows.forEach((r) => {
      ctx.strokeStyle = c.border;
      ctx.beginPath();
      ctx.moveTo(PAD, y + 0.5);
      ctx.lineTo(W - PAD, y + 0.5);
      ctx.stroke();
      const vals = [...r.values.map(spec.format), ...(spec.share ? [percent(r.values[0] ?? 0, total, spec.intl ?? "de-DE")] : [])];
      ctx.fillStyle = c.text;
      ctx.textAlign = "left";
      ctx.fillText(ellipsis(ctx, r.label, firstW - 16), PAD + 12, y + 24);
      ctx.textAlign = "right";
      vals.forEach((v, i) => ctx.fillText(v, PAD + firstW + (i + 1) * 180 - 12, y + 24));
      y += 36;
    });
    ctx.textAlign = "left";
    y += 8;
  } else if (spec.kind === "balken") {
    const labelW = 300;
    const valueW = 120;
    const barW = W - 2 * PAD - labelW - valueW - 24;
    const max = Math.max(1, ...spec.rows.map((r) => r.values[0] ?? 0));
    ctx.font = f(15);
    spec.rows.forEach((r) => {
      const v = r.values[0] ?? 0;
      ctx.fillStyle = c.muted;
      ctx.textAlign = "left";
      ctx.fillText(ellipsis(ctx, r.label, labelW - 16), PAD, y + 23);
      ctx.fillStyle = c.soft;
      ctx.fillRect(PAD + labelW, y + 6, barW, 24);
      ctx.fillStyle = c.series[0];
      const w = (v / max) * barW;
      if (v) roundRight(ctx, PAD + labelW, y + 6, Math.max(3, w), 24, 4);
      ctx.fillStyle = c.text;
      ctx.textAlign = "right";
      ctx.font = f(15, 600);
      ctx.fillText(spec.format(v), W - PAD, y + 23);
      ctx.font = f(15);
      y += 36;
    });
    ctx.textAlign = "left";
    y += 8;
  } else if (spec.kind === "torte") {
    const folded = foldRows(
      spec.rows.map((r) => ({ label: r.label, value: r.values[0] ?? 0 })),
      spec.otherLabel ?? "Sonstige",
    );
    const cx = PAD + 170;
    const cy = y + 180;
    const R = 160;
    const r0 = 92;
    let a = -Math.PI / 2;
    const gap = folded.filter((s) => s.value > 0).length > 1 ? 0.012 : 0;
    folded.forEach((s, i) => {
      if (!s.value || !total) return;
      const da = (s.value / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a + gap, a + da - gap);
      ctx.arc(cx, cy, r0, a + da - gap, a + gap, true);
      ctx.closePath();
      ctx.fillStyle = c.series[i % 8];
      ctx.fill();
      a += da;
    });
    if (!total) {
      ctx.strokeStyle = c.border;
      ctx.lineWidth = R - r0;
      ctx.beginPath();
      ctx.arc(cx, cy, (R + r0) / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.textAlign = "center";
    ctx.fillStyle = c.text;
    ctx.font = f(30, 600);
    ctx.fillText(spec.format(total), cx, cy + 6);
    ctx.font = f(14);
    ctx.fillStyle = c.muted;
    ctx.fillText(spec.head[1] ?? "", cx, cy + 30);
    ctx.textAlign = "left";
    // Legende mit Wert und Anteil
    const lx = PAD + 400;
    const right = Math.min(W - PAD, lx + 620);
    let ly = y + 20;
    folded.forEach((s, i) => {
      ctx.fillStyle = c.series[i % 8];
      ctx.fillRect(lx, ly + 4, 16, 16);
      ctx.fillStyle = c.text;
      ctx.font = f(16);
      ctx.fillText(ellipsis(ctx, s.label, right - lx - 260), lx + 28, ly + 18);
      ctx.textAlign = "right";
      ctx.font = f(16, 600);
      ctx.fillText(spec.format(s.value), right - 110, ly + 18);
      ctx.font = f(16);
      ctx.fillStyle = c.muted;
      ctx.fillText(percent(s.value, total, spec.intl ?? "de-DE"), right, ly + 18);
      ctx.textAlign = "left";
      ly += 36;
    });
    y += bodyH;
  } else {
    // Linie (auch mehrere Reihen)
    const top = y + (series > 1 ? 32 : 0);
    if (series > 1) {
      let lx = PAD;
      ctx.font = f(14);
      spec.head.slice(1).forEach((h, i) => {
        ctx.fillStyle = c.series[i % 8];
        ctx.fillRect(lx, y + 8, 18, 3);
        ctx.fillStyle = c.muted;
        ctx.fillText(h, lx + 26, y + 14);
        lx += 26 + ctx.measureText(h).width + 24;
      });
    }
    const left = PAD + 50;
    const right = W - PAD;
    const h = 330;
    const max = Math.max(1, ...spec.rows.flatMap((r) => r.values));
    const ticks = niceTicks(max);
    const tmax = ticks.at(-1)!;
    const X = (i: number) => left + (n <= 1 ? (right - left) / 2 : (i / (n - 1)) * (right - left));
    const Y = (v: number) => top + h - (v / tmax) * h;
    ctx.font = f(13);
    ticks.forEach((t) => {
      ctx.strokeStyle = c.border;
      ctx.beginPath();
      ctx.moveTo(left, Y(t) + 0.5);
      ctx.lineTo(right, Y(t) + 0.5);
      ctx.stroke();
      ctx.fillStyle = c.muted;
      ctx.textAlign = "right";
      ctx.fillText(spec.format(t), left - 10, Y(t) + 4);
    });
    ctx.textAlign = "center";
    const every = Math.max(1, Math.ceil(n / 8));
    spec.rows.forEach((r, i) => {
      if (i % every !== 0) return;
      // Erste/letzte Beschriftung bündig, damit nichts am Rand abgeschnitten wird
      ctx.textAlign = n > 1 && i === 0 ? "left" : n > 1 && i === n - 1 ? "right" : "center";
      ctx.fillText(ellipsis(ctx, r.short ?? r.label, ((right - left) / n) * every - 8), X(i), top + h + 24);
    });
    ctx.textAlign = "left";
    for (let s = 0; s < series; s++) {
      ctx.strokeStyle = c.series[s % 8];
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      spec.rows.forEach((r, i) => (i ? ctx.lineTo(X(i), Y(r.values[s] ?? 0)) : ctx.moveTo(X(i), Y(r.values[s] ?? 0))));
      ctx.stroke();
      if (n <= 40) {
        ctx.fillStyle = c.series[s % 8];
        spec.rows.forEach((r, i) => {
          ctx.beginPath();
          ctx.arc(X(i), Y(r.values[s] ?? 0), 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
    ctx.lineWidth = 1;
    y += bodyH;
  }

  if (spec.footer) {
    ctx.fillStyle = c.text;
    ctx.font = f(16, 600);
    ctx.fillText(spec.footer, PAD, y + 24);
    y += 36;
  }
  ctx.font = f(14);
  ctx.fillStyle = c.muted;
  noteLines.forEach((l) => {
    ctx.fillText(l, PAD, y + 16);
    y += 22;
  });
  if (spec.stamp) {
    ctx.font = f(13);
    ctx.fillText(spec.stamp, PAD, H - 22);
  }

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (blob) download(blob, fileName(spec.title, "png"));
}

function roundRight(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}
