"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileSpreadsheet, ImageDown } from "lucide-react";
import { downloadCsv, downloadPng, foldRows, percent, type ExportSpec } from "@/lib/chart-export";

/**
 * Schlanke SVG-Diagramme ohne Bibliothek: Linien und Balken mit Tooltip beim
 * Überfahren oder Antippen, Legende ab zwei Reihen und einer Tabellenansicht.
 * Farben kommen aus den Theme-Variablen (--chart-1, --chart-2, --accent).
 */

const SERIES_COLORS = ["var(--chart-1)", "var(--chart-2)"];

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Ganzzahlige, runde Achsenschritte (1, 2, 5, 10 …), höchstens fünf Linien */
function ticks(max: number) {
  const steps = [1, 2, 5];
  for (let mag = 1; ; mag *= 10) {
    for (const st of steps) {
      const step = st * mag;
      const top = Math.max(step, Math.ceil(max / step) * step);
      if (top / step <= 4) return Array.from({ length: top / step + 1 }, (_, i) => i * step);
    }
  }
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 80), width - 80);
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-lg"
      style={{ left, top: y - 8 }}
    >
      {children}
    </div>
  );
}

/** Knöpfe „CSV“ und „Bild“ unter einem Diagramm oder einer Tabelle */
export function ExportButtons({ spec, className }: { spec: Omit<ExportSpec, "stamp" | "intl" | "otherLabel">; className?: string }) {
  const tr = useT();
  const [busy, setBusy] = useState(false);
  const full = (): ExportSpec => ({
    ...spec,
    intl: tr.intl,
    otherLabel: tr("Sonstige"),
    stamp: tr("Organizer · erstellt am {date}", { date: tr.fmt(new Date(), "d.M.yyyy HH:mm") }),
  });
  const btn =
    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-surface-2 hover:text-text disabled:opacity-50";
  return (
    <div className={`flex shrink-0 items-center gap-1 ${className ?? ""}`}>
      <button type="button" className={btn} onClick={() => downloadCsv(full())} title={tr("Als CSV herunterladen (Excel)")}>
        <FileSpreadsheet className="size-3.5" /> CSV
      </button>
      <button
        type="button"
        className={btn}
        disabled={busy}
        title={tr("Als Bild (PNG) herunterladen")}
        onClick={async () => {
          setBusy(true);
          try {
            await downloadPng(full());
          } finally {
            setBusy(false);
          }
        }}
      >
        <ImageDown className="size-3.5" /> {tr("Bild")}
      </button>
    </div>
  );
}

/** Zeile unter Diagrammen: aufklappbare Tabelle links, Export rechts */
function Footer({ table, spec }: { table: ReactNode; spec?: Omit<ExportSpec, "stamp" | "intl" | "otherLabel"> }) {
  return (
    <div className="mt-2 flex items-start gap-2">
      <div className="min-w-0 flex-1">{table}</div>
      {spec && <ExportButtons spec={spec} />}
    </div>
  );
}

function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const tr = useT();
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted select-none hover:text-text">{tr("Als Tabelle")}</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-border">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-surface-2">
            <tr>
              {head.map((h, i) => (
                <th key={h} className={i ? "px-3 py-1.5 text-right font-medium" : "px-3 py-1.5 font-medium"}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={j ? "px-3 py-1 text-right tabular-nums" : "px-3 py-1"}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((s) => (
        <li key={s.label} className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function LineChart({
  labels,
  longLabels,
  series,
  height = 220,
  single = "var(--accent)",
  unit = "",
  exportTitle,
  exportSubtitle,
}: {
  labels: string[];
  longLabels: string[];
  series: { label: string; values: number[] }[];
  height?: number;
  /** Farbe, wenn es nur eine Reihe gibt */
  single?: string;
  unit?: string;
  /** Mit Titel: Knöpfe „CSV“ und „Bild“ anzeigen */
  exportTitle?: string;
  exportSubtitle?: string;
}) {
  const tr = useT();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const colors = series.length === 1 ? [single] : SERIES_COLORS;
  const pad = { l: 32, r: series.length > 1 ? 84 : 12, t: 12, b: 24 };
  const w = Math.max(width - pad.l - pad.r, 10);
  const h = height - pad.t - pad.b;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const yt = ticks(max);
  const top = yt.at(-1)!;
  const n = labels.length;
  const x = (i: number) => pad.l + (n === 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v: number) => pad.t + h - (v / top) * h;
  // Höchstens ca. 8 Achsenbeschriftungen
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 70))));

  // Endbeschriftungen ohne Überlappung
  const endLabels = series
    .map((s, i) => ({ label: s.label, color: colors[i], value: s.values[n - 1] ?? 0, y: y(s.values[n - 1] ?? 0) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++)
    if (endLabels[i].y - endLabels[i - 1].y < 14) endLabels[i].y = endLabels[i - 1].y + 14;

  function pick(clientX: number, rect: DOMRect) {
    const rel = clientX - rect.left - pad.l;
    setHover(Math.min(n - 1, Math.max(0, Math.round((rel / w) * (n - 1)))));
  }

  return (
    <div>
      {series.length > 1 && <Legend items={series.map((s, i) => ({ label: s.label, color: colors[i] }))} />}
      <div ref={ref} className="relative" style={{ height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            className="touch-pan-y overflow-visible"
            role="img"
            aria-label={series.map((s) => tr("{label}: {v1} insgesamt", { label: s.label, v1: s.values.reduce((a, b) => a + b, 0) })).join(", ")}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setHover(null)}
          >
            {yt.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
                <text x={pad.l - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--muted)">
                  {t}
                </text>
              </g>
            ))}
            {labels.map((l, i) =>
              i % every === 0 ? (
                <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize={11} fill="var(--muted)">
                  {l}
                </text>
              ) : null,
            )}
            {/* Direkte Beschriftung am Linienende (Text in Textfarbe, Farbe nur am Punkt) */}
            {series.length > 1 &&
              endLabels.map((e) => (
                <g key={e.label}>
                  <circle cx={x(n - 1)} cy={y(e.value)} r={3} fill={e.color} />
                  <text x={x(n - 1) + 8} y={e.y} dy="0.32em" fontSize={11} fill="var(--text)">
                    {e.label}
                  </text>
                </g>
              ))}
            {hover !== null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.t}
                y2={pad.t + h}
                stroke="var(--muted)"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}
            {series.map((s, si) => (
              <g key={s.label}>
                <path
                  d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ")}
                  fill="none"
                  stroke={colors[si]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {hover !== null && (
                  <circle
                    cx={x(hover)}
                    cy={y(s.values[hover])}
                    r={4.5}
                    fill={colors[si]}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                )}
                {n <= 1 && s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={colors[si]} />)}
              </g>
            ))}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <Tooltip x={x(hover)} y={Math.min(...series.map((s) => y(s.values[hover])))} width={width}>
            <p className="mb-1 font-medium">{longLabels[hover]}</p>
            {series.map((s, i) => (
              <p key={s.label} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: colors[i] }} />
                {s.label}:{" "}
                <span className="font-medium tabular-nums">
                  {s.values[hover]}
                  {unit}
                </span>
              </p>
            ))}
          </Tooltip>
        )}
      </div>
      <Footer
        table={
          <TableView
            head={[tr("Zeitraum"), ...series.map((s) => s.label)]}
            rows={labels.map((_, i) => [longLabels[i], ...series.map((s) => s.values[i])])}
          />
        }
        spec={
          exportTitle
            ? {
                title: exportTitle,
                subtitle: exportSubtitle,
                kind: "linie",
                head: [tr("Zeitraum"), ...series.map((s) => s.label)],
                rows: labels.map((_, i) => ({ label: longLabels[i], short: labels[i], values: series.map((s) => s.values[i]) })),
                format: (v) => tr.num(v),
              }
            : undefined
        }
      />
    </div>
  );
}

function formatBytes(bytes: number, intl = "de-DE") {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString(intl, { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
}

export function BarChart({
  items,
  unit = "count",
  color = "var(--accent)",
  valueLabel = "Anzahl",
  exportTitle,
  exportSubtitle,
}: {
  items: { label: string; value: number; hint?: string }[];
  unit?: "count" | "bytes";
  color?: string;
  valueLabel?: string;
  /** Mit Titel: Knöpfe „CSV“ und „Bild“ anzeigen */
  exportTitle?: string;
  exportSubtitle?: string;
}) {
  const tr = useT();
  const format = (v: number) => (unit === "bytes" ? formatBytes(v, tr.intl) : tr.num(v));
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      {/* Gemeinsames Raster (subgrid): alle Balken beginnen an derselben Stelle */}
      <ul className="grid grid-cols-[minmax(4.5rem,max-content)_1fr_auto] gap-x-3 gap-y-2.5" onPointerLeave={() => setHover(null)}>
        {items.map((it, i) => (
          <li
            key={it.label}
            className="col-span-3 grid grid-cols-subgrid items-center text-sm"
            onPointerEnter={() => setHover(i)}
            title={it.hint ? `${it.label}: ${format(it.value)} · ${it.hint}` : `${it.label}: ${format(it.value)}`}
          >
            <span className="max-w-48 truncate text-muted sm:max-w-64">{it.label}</span>
            <span className="relative h-5 rounded-r-[4px] bg-surface-2/60">
              <span
                className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width,opacity]"
                style={{
                  width: `${(it.value / max) * 100}%`,
                  minWidth: it.value ? 3 : 0,
                  background: color,
                  opacity: hover === null || hover === i ? 1 : 0.45,
                }}
              />
            </span>
            <span className="min-w-8 text-right font-medium tabular-nums">{format(it.value)}</span>
          </li>
        ))}
      </ul>
      <Footer
        table={
          <TableView
            head={["", tr(valueLabel), ...(items.some((i) => i.hint) ? [tr("Info")] : [])]}
            rows={items.map((i) => [i.label, format(i.value), ...(items.some((x) => x.hint) ? [i.hint ?? ""] : [])])}
          />
        }
        spec={
          exportTitle
            ? {
                title: exportTitle,
                subtitle: exportSubtitle,
                kind: "balken",
                head: [exportTitle, tr(valueLabel)],
                rows: items.map((i) => ({ label: i.label, values: [i.value] })),
                format,
              }
            : undefined
        }
      />
    </div>
  );
}

/**
 * Torte (als Ring) mit Legende, Wert und Anteil je Gruppe. Mehr als acht Gruppen
 * werden zu „Sonstige“ zusammengefasst; die Tabelle darunter zeigt alle.
 */
export function PieChart({
  items,
  unit = "count",
  valueLabel = "Anzahl",
}: {
  items: { label: string; value: number }[];
  unit?: "count" | "bytes";
  valueLabel?: string;
}) {
  const tr = useT();
  const format = (v: number) => (unit === "bytes" ? formatBytes(v, tr.intl) : tr.num(v));
  const [hover, setHover] = useState<number | null>(null);
  const slices = foldRows(items, tr("Sonstige"));
  const total = slices.reduce((s, x) => s + x.value, 0);
  const R = 90;
  const r0 = 56;
  const size = 2 * R + 8;
  const c = size / 2;
  const arcs: { d: string; i: number }[] = [];
  let a = -Math.PI / 2;
  const many = slices.filter((s) => s.value > 0).length > 1;
  slices.forEach((s, i) => {
    if (!s.value || !total) return;
    const da = (s.value / total) * Math.PI * 2;
    const g = many ? 0.015 : 0;
    const a0 = a + g;
    const a1 = a + da - g;
    const p = (r: number, ang: number) => `${c + r * Math.cos(ang)},${c + r * Math.sin(ang)}`;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    // Voller Ring (nur eine Gruppe): zwei Halbkreise, sonst verschwindet der Bogen
    arcs.push({
      d:
        da >= Math.PI * 2 - 0.0001
          ? `M${p(R, -Math.PI / 2)} A${R},${R} 0 1 1 ${p(R, Math.PI / 2)} A${R},${R} 0 1 1 ${p(R, -Math.PI / 2)} M${p(r0, -Math.PI / 2)} A${r0},${r0} 0 1 0 ${p(r0, Math.PI / 2)} A${r0},${r0} 0 1 0 ${p(r0, -Math.PI / 2)}Z`
          : `M${p(R, a0)} A${R},${R} 0 ${large} 1 ${p(R, a1)} L${p(r0, a1)} A${r0},${r0} 0 ${large} 0 ${p(r0, a0)}Z`,
      i,
    });
    a += da;
  });
  const shown = hover !== null ? slices[hover] : null;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start" onPointerLeave={() => setHover(null)}>
      <svg width={size} height={size} role="img" aria-label={slices.map((s) => `${s.label}: ${format(s.value)}`).join(", ")} className="shrink-0">
        {total === 0 && <circle cx={c} cy={c} r={(R + r0) / 2} fill="none" stroke="var(--border)" strokeWidth={R - r0} />}
        {arcs.map(({ d, i }) => (
          <path
            key={i}
            d={d}
            fillRule="evenodd"
            fill={`var(--chart-${(i % 8) + 1})`}
            opacity={hover === null || hover === i ? 1 : 0.4}
            onPointerEnter={() => setHover(i)}
            onPointerDown={() => setHover(i)}
            className="transition-opacity"
          />
        ))}
        <text x={c} y={c - 2} textAnchor="middle" fontSize={shown ? 18 : 22} fontWeight={600} fill="var(--text)">
          {shown ? format(shown.value) : format(total)}
        </text>
        <text x={c} y={c + 18} textAnchor="middle" fontSize={11} fill="var(--muted)">
          {shown ? percent(shown.value, total, tr.intl) : tr(valueLabel)}
        </text>
      </svg>
      <ul className="flex w-full min-w-0 flex-col gap-1.5 text-sm">
        {slices.map((s, i) => (
          <li
            key={s.label}
            onPointerEnter={() => setHover(i)}
            className={cn("grid grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded px-1", hover === i && "bg-surface-2")}
            title={"folded" in s && s.folded ? tr("{n} kleinere Gruppen zusammengefasst", { n: s.folded }) : undefined}
          >
            <span className="size-3 rounded-sm" style={{ background: `var(--chart-${(i % 8) + 1})` }} />
            <span className="truncate">{s.label}</span>
            <span className="font-medium tabular-nums">{format(s.value)}</span>
            <span className="w-14 text-right text-muted tabular-nums">{percent(s.value, total, tr.intl)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
