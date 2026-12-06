import { getT } from "@/server/i18n";
import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { adminStats, EVENT_FILTERS, isPeriod, parseEventFilter, PERIODS, userStats, type PeriodKey } from "@/server/stats";
import { Crown, Globe, UserCheck } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { Card, PageHeader, cn } from "@/components/ui";
import { db } from "@/lib/db";
import { parseReport, parseSavedReports } from "@/lib/reports";
import { reportOptions, runReport } from "@/server/reports";
import { ReportBuilder } from "./report-builder";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Auswertungen") };
}

export default async function StatsPage({ searchParams }: PageProps<"/auswertungen">) {
  const tr = await getT();
  const user = await requireUser();
  const sp = await searchParams;
  const custom = sp.ansicht === "eigene";
  const tabs = (
    <nav className="-mt-2 mb-5 flex gap-1 border-b border-border" aria-label={tr("Ansicht")}>
      {(
        [
          ["standard", tr("Standard"), "/auswertungen"],
          ["eigene", tr("Eigene Auswertung"), "/auswertungen?ansicht=eigene"],
        ] as const
      ).map(([k, label, href]) => {
        const on = (k === "eigene") === custom;
        return (
          <Link
            key={k}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              on ? "border-accent text-accent" : "border-transparent text-muted hover:text-text",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );

  if (custom) {
    const params = parseReport(sp as Record<string, unknown>);
    const [options, result, me] = await Promise.all([
      reportOptions(user),
      runReport(user, params),
      db.user.findUnique({ where: { id: user.id }, select: { savedReports: true } }),
    ]);
    // Quelle ohne Recht: auf die erste erlaubte umstellen
    if (!options.sources.includes(params.q) && options.sources.length) {
      const fixed = parseReport({ ...sp, q: options.sources[0] });
      return (
        <>
          <PageHeader title={tr("Auswertungen")} description={tr("Selbst zusammenstellen, was ausgewertet wird")} />
          {tabs}
          <ReportBuilder params={fixed} saved={parseSavedReports(me?.savedReports)} options={options} result={await runReport(user, fixed)} meId={user.id} />
        </>
      );
    }
    return (
      <>
        <PageHeader title={tr("Auswertungen")} description={tr("Selbst zusammenstellen, was ausgewertet wird")} />
        {tabs}
        {options.sources.length === 0 ? (
          <p className="text-sm text-muted">{tr("Dafür fehlt dir das Recht.")}</p>
        ) : (
          <ReportBuilder
            params={params}
            savedId={typeof sp.b === "string" ? sp.b : undefined}
            saved={parseSavedReports(me?.savedReports)}
            options={options}
            result={result}
            meId={user.id}
          />
        )}
      </>
    );
  }

  const period: PeriodKey = isPeriod(sp.zeitraum) ? sp.zeitraum : "90";
  const isAdmin = user.role === "admin";
  const filter = parseEventFilter(sp.termine);
  const [s, a] = await Promise.all([userStats(user, period, filter), isAdmin ? adminStats(period) : null]);
  // Link zum Umschalten eines Filters (mindestens einer bleibt an)
  const toggleHref = (k: string) => {
    const next = new Set(filter);
    if (next.has(k as never)) next.delete(k as never);
    else next.add(k as never);
    const v = [...next].join(",");
    return `/auswertungen?zeitraum=${period}${v ? `&termine=${v}` : ""}`;
  };
  const filterIcon = { meine: Crown, teilnehmer: UserCheck, oeffentlich: Globe } as const;
  const per = s.bucket === "day" ? tr("pro Tag") : tr("pro Woche");
  const subAll = `${tr(PERIODS[period].label)} · ${tr("Alle Nutzer")}`;
  const sub = `${tr(PERIODS[period].label)} · ${user.name}`;

  return (
    <>
      <PageHeader
        title={tr("Auswertungen")}
        description={tr("Aufgaben und Termine im Verlauf")}
        action={
          <nav className="flex rounded-lg border border-border bg-surface p-0.5" aria-label={tr("Zeitraum")}>
            {(Object.keys(PERIODS) as PeriodKey[]).map((k) => (
              <Link
                key={k}
                href={`/auswertungen?zeitraum=${k}&termine=${[...filter].join(",")}`}
                aria-current={k === period ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1 text-sm",
                  k === period ? "bg-accent-soft font-medium text-accent" : "text-muted hover:text-text",
                )}
              >
                {tr(PERIODS[k].label)}
              </Link>
            ))}
          </nav>
        }
      />
      {tabs}

      {/* Filter für die Termin-Auswertungen */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{tr("Termine:")}</span>
        {EVENT_FILTERS.map((f) => {
          const on = filter.has(f.key);
          const Icon = filterIcon[f.key];
          const last = on && filter.size === 1;
          return (
            <Link
              key={f.key}
              href={last ? "#" : toggleHref(f.key)}
              aria-pressed={on}
              aria-disabled={last || undefined}
              title={last ? tr("Mindestens ein Filter bleibt aktiv") : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition",
                on ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface text-muted hover:text-text",
                last && "cursor-default",
              )}
            >
              <Icon className="size-3.5" /> {tr(f.label)}
            </Link>
          );
        })}
      </div>

      {/* Kennzahlen */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {s.tasks && (
          <>
            <Stat label={tr("Erledigte Aufgaben")} value={s.tasks.doneTotal} />
            <Stat label={tr("Neue Aufgaben")} value={s.tasks.createdTotal} />
            <Stat label={tr("Jetzt überfällig")} value={s.tasks.overdueNow} danger={s.tasks.overdueNow > 0} />
          </>
        )}
        <Stat label={tr("Termine im Zeitraum")} value={s.events.total} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {s.tasks && (
          <>
            <Section title={tr("Aufgaben {per}", { per })} hint={tr("Neu angelegt und erledigt")} wide>
              <LineChart exportTitle={tr("Aufgaben {per}", { per })} exportSubtitle={sub} labels={s.labels} longLabels={s.longLabels} series={s.tasks.flow} />
            </Section>
            <Section title={tr("Überfällige Aufgaben")} hint={tr("Stand am Ende jedes Abschnitts ({per})", { per })}>
              <LineChart exportTitle={tr("Überfällige Aufgaben")} exportSubtitle={sub}
                labels={s.labels}
                longLabels={s.longLabels}
                series={[{ label: tr("Überfällig"), values: s.tasks.overdue }]}
                single={"var(--danger)"}
                height={180}
              />
            </Section>
            <Section title={tr("Aufgaben nach Status")} hint={tr("Alle Aufgaben, aktueller Stand")}>
              <BarChart exportTitle={tr("Aufgaben nach Status")} exportSubtitle={sub} items={s.tasks.byStatus} />
            </Section>
            <Section title={tr("Offene Aufgaben nach Priorität")} hint={tr("Offen und in Arbeit")}>
              <BarChart exportTitle={tr("Offene Aufgaben nach Priorität")} exportSubtitle={sub} items={s.tasks.byPriority} />
            </Section>
          </>
        )}
        <Section title={tr("Termine {per}", { per })} hint={tr("Gewählte Termine bis Ende heute, Serien einzeln gezählt")}>
          <LineChart exportTitle={tr("Termine {per}", { per })} exportSubtitle={sub} labels={s.labels} longLabels={s.longLabels} series={[{ label: tr("Termine"), values: s.events.flow }]} height={180} />
        </Section>
        <Section title={tr("Termine pro Wochentag")} hint={tr("Im gewählten Zeitraum, Serien einzeln gezählt")}>
          <BarChart exportTitle={tr("Termine pro Wochentag")} exportSubtitle={sub} items={s.events.byWeekday} />
        </Section>
      </div>

      {a && (
        <>
          <h2 className="mt-10 mb-1 text-lg font-semibold">{tr("Für Admins")}</h2>
          <p className="mb-4 text-sm text-muted">
            {tr("Aus dem Aktivitätsprotokoll und der Dokumentablage, für alle Nutzer.")}</p>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={tr("Aktive Nutzer")} value={a.activeUsers} />
            <Stat label={tr("Anmeldungen")} value={a.loginsTotal} />
            <Stat label={tr("Fehlgeschlagene Anmeldungen")} value={a.failedTotal} danger={a.failedTotal > 0} />
            <Stat label={tr("Speicher belegt")} value={tr.bytes(a.storageTotal)} />
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Section title={tr("Aktivität {per}", { per })} hint={tr("Änderungen an Einträgen und Anmeldungen")} wide>
              {a.loginsTotal + a.changesTotal === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  {tr("Noch keine Einträge im Protokoll für diesen Zeitraum.")}</p>
              ) : (
                <LineChart exportTitle={tr("Aktivität {per}", { per })} exportSubtitle={subAll} labels={a.labels} longLabels={a.longLabels} series={a.activity} />
              )}
            </Section>
            <Section title={tr("Speicher nach Ordner")} hint={tr("Oberste Ordner-Ebene, alle Nutzer")}>
              {a.storage.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">{tr("Noch keine Dokumente.")}</p>
              ) : (
                <BarChart exportTitle={tr("Speicher nach Ordner")} exportSubtitle={subAll}
                  unit="bytes"
                  valueLabel={tr("Größe")}
                  items={a.storage.map((x) => ({
                    label: x.label,
                    value: x.value,
                    hint: `${x.count} ${x.count === 1 ? tr("Datei") : tr("Dateien")}`,
                  }))}
                />
              )}
            </Section>
          </div>
        </>
      )}
    </>
  );
}

function Stat({ label, value, danger }: { label: string; value: number | string; danger?: boolean }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", danger && "text-danger")}>{value}</p>
    </Card>
  );
}

function Section({
  title,
  hint,
  wide,
  children,
}: {
  title: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className={cn("min-w-0 p-4", wide && "lg:col-span-2")}>
      <h3 className="font-semibold">{title}</h3>
      {hint && <p className="mb-3 text-xs text-muted">{hint}</p>}
      {children}
    </Card>
  );
}
