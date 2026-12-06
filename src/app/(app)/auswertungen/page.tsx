import { getT } from "@/server/i18n";
import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { adminStats, isPeriod, PERIODS, userStats, type PeriodKey } from "@/server/stats";
import { BarChart, LineChart } from "@/components/charts";
import { Card, PageHeader, cn } from "@/components/ui";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Auswertungen") };
}

export default async function StatsPage({ searchParams }: PageProps<"/auswertungen">) {
  const tr = await getT();
  const user = await requireUser();
  const sp = await searchParams;
  const period: PeriodKey = isPeriod(sp.zeitraum) ? sp.zeitraum : "90";
  const isAdmin = user.role === "admin";
  const [s, a] = await Promise.all([userStats(user, period), isAdmin ? adminStats(period) : null]);
  const per = s.bucket === "day" ? tr("pro Tag") : tr("pro Woche");

  return (
    <>
      <PageHeader
        title={tr("Auswertungen")}
        description={tr("Deine Aufgaben und Termine im Verlauf.")}
        action={
          <nav className="flex rounded-lg border border-border bg-surface p-0.5" aria-label={tr("Zeitraum")}>
            {(Object.keys(PERIODS) as PeriodKey[]).map((k) => (
              <Link
                key={k}
                href={`/auswertungen?zeitraum=${k}`}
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
              <LineChart labels={s.labels} longLabels={s.longLabels} series={s.tasks.flow} />
            </Section>
            <Section title={tr("Überfällige Aufgaben")} hint={tr("Stand am Ende jedes Abschnitts ({per})", { per })}>
              <LineChart
                labels={s.labels}
                longLabels={s.longLabels}
                series={[{ label: tr("Überfällig"), values: s.tasks.overdue }]}
                single={"var(--danger)"}
                height={180}
              />
            </Section>
            <Section title={tr("Aufgaben nach Status")} hint={tr("Alle Aufgaben, aktueller Stand")}>
              <BarChart items={s.tasks.byStatus} />
            </Section>
            <Section title={tr("Offene Aufgaben nach Priorität")} hint={tr("Offen und in Arbeit")}>
              <BarChart items={s.tasks.byPriority} />
            </Section>
          </>
        )}
        <Section title={tr("Termine {per}", { per })} hint={tr("Eigene und eingeladene Termine bis Ende heute, Serien einzeln gezählt")}>
          <LineChart labels={s.labels} longLabels={s.longLabels} series={[{ label: tr("Termine"), values: s.events.flow }]} height={180} />
        </Section>
        <Section title={tr("Termine pro Wochentag")} hint={tr("Im gewählten Zeitraum, Serien einzeln gezählt")}>
          <BarChart items={s.events.byWeekday} />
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
                <LineChart labels={a.labels} longLabels={a.longLabels} series={a.activity} />
              )}
            </Section>
            <Section title={tr("Speicher nach Ordner")} hint={tr("Oberste Ordner-Ebene, alle Nutzer")}>
              {a.storage.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">{tr("Noch keine Dokumente.")}</p>
              ) : (
                <BarChart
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
