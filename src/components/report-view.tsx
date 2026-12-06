"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { BarChart, ExportButtons, LineChart, PieChart } from "@/components/charts";
import { Card, cn } from "@/components/ui";
import { percent } from "@/lib/chart-export";
import type { ReportParams, ReportResult } from "@/lib/reports";

/** Ergebnis als Tabelle oder Diagramm, mit Gesamt, Hinweisen und Export */
export function ReportView({
  result: r,
  display,
  name,
  href,
  compact = false,
}: {
  result: ReportResult;
  display: ReportParams["als"];
  /** Gespeicherter Name (Übersicht): ersetzt die Überschrift, Einstellungen stehen darunter */
  name?: string;
  /** Link „Öffnen“ zur Auswertung (Übersicht) */
  href?: string;
  /** Kleine Kachel auf der Übersicht: niedrigere Diagramme, ohne Hinweise */
  compact?: boolean;
}) {
  const tr = useT();
  const format = (v: number) => (r.unit === "bytes" ? tr.bytes(v) : tr.num(v));
  const empty = r.total === 0;
  const items = r.rows.map((x) => ({ label: x.label, value: x.value }));
  const kind = display === "linie" && !r.time ? "balken" : display;
  // „Ohne Datum“ passt nicht auf die Zeitachse der Linie (steht in Tabelle und Gesamt)
  const line = r.rows.filter((x) => x.key !== "__ohne__");
  return (
    <Card className="h-full min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-start gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{name ?? r.title}</h2>
          <p className={cn("text-xs text-muted", compact && "line-clamp-2")} title={compact ? `${r.title} · ${r.subtitle}` : undefined}>
            {name ? `${r.title} · ${r.subtitle}` : r.subtitle}
          </p>
        </div>
        {href && (
          <Link href={href} prefetch={false} className="text-sm text-accent hover:underline">
            {tr("Öffnen")}
          </Link>
        )}
        {!compact && <ExportButtons
          spec={{
            title: r.title,
            subtitle: r.subtitle,
            kind,
            head: [r.groupLabel || r.title, r.valueLabel],
            rows: (kind === "linie" ? line : r.rows).map((x) => ({ label: x.label, short: x.short, values: [x.value] })),
            format,
            footer: `${tr("Gesamt")}: ${format(r.total)}`,
            notes: r.notes,
            share: !r.time,
            shareLabel: tr("Anteil"),
          }}
        />}
      </div>
      {empty ? (
        <p className="py-10 text-center text-sm text-muted">{tr("Keine Einträge für diese Auswahl.")}</p>
      ) : kind === "tabelle" ? (
        <div className={cn("overflow-auto rounded-lg border border-border", compact ? "max-h-64" : "max-h-[32rem]")}>
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th className="px-3 py-2 font-medium">{r.groupLabel || r.title}</th>
                <th className="px-3 py-2 text-right font-medium">{r.valueLabel}</th>
                {!r.time && <th className="px-3 py-2 text-right font-medium">{tr("Anteil")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {r.rows.map((x) => (
                <tr key={x.key}>
                  <td className="px-3 py-1.5">{x.label}</td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">{format(x.value)}</td>
                  {!r.time && <td className="px-3 py-1.5 text-right whitespace-nowrap text-muted tabular-nums">{percent(x.value, r.rows.reduce((s, y) => s + y.value, 0), tr.intl)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : kind === "torte" ? (
        <PieChart items={items} unit={r.unit} valueLabel={r.valueLabel} />
      ) : kind === "linie" ? (
        <LineChart
          labels={line.map((x) => x.short ?? x.label)}
          longLabels={line.map((x) => x.label)}
          series={[{ label: r.valueLabel, values: line.map((x) => x.value) }]}
          height={compact ? 160 : undefined}
        />
      ) : (
        <BarChart items={items} unit={r.unit} valueLabel={r.valueLabel} />
      )}
      <p className="mt-3 text-sm font-medium">
        {tr("Gesamt")}: <span className="tabular-nums">{format(r.total)}</span>
      </p>
      {!compact && r.notes.map((n) => (
        <p key={n} className="mt-1 text-xs text-muted">
          {n}
        </p>
      ))}
    </Card>
  );
}
