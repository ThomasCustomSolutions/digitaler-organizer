"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useRef, useState, type ReactNode } from "react";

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

function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const tr = useT();
  return (
    <details className="mt-2 text-xs">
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
}: {
  labels: string[];
  longLabels: string[];
  series: { label: string; values: number[] }[];
  height?: number;
  /** Farbe, wenn es nur eine Reihe gibt */
  single?: string;
  unit?: string;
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
      <TableView
        head={[tr("Zeitraum"), ...series.map((s) => s.label)]}
        rows={labels.map((_, i) => [longLabels[i], ...series.map((s) => s.values[i])])}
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
}: {
  items: { label: string; value: number; hint?: string }[];
  unit?: "count" | "bytes";
  color?: string;
  valueLabel?: string;
}) {
  const tr = useT();
  const format = (v: number) => (unit === "bytes" ? formatBytes(v, tr.intl) : tr.num(v));
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      <ul className="flex flex-col gap-2.5" onPointerLeave={() => setHover(null)}>
        {items.map((it, i) => (
          <li
            key={it.label}
            className="grid grid-cols-[minmax(4.5rem,auto)_1fr_auto] items-center gap-3 text-sm"
            onPointerEnter={() => setHover(i)}
            title={it.hint ? `${it.label}: ${format(it.value)} · ${it.hint}` : `${it.label}: ${format(it.value)}`}
          >
            <span className="truncate text-muted">{it.label}</span>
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
      <TableView
        head={["", tr(valueLabel), ...(items.some((i) => i.hint) ? [tr("Info")] : [])]}
        rows={items.map((i) => [i.label, format(i.value), ...(items.some((x) => x.hint) ? [i.hint ?? ""] : [])])}
      />
    </div>
  );
}
