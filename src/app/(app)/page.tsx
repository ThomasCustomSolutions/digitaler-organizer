import { getT } from "@/server/i18n";
import { can, requireUser } from "@/lib/session";
import { DashboardGrid } from "@/components/dashboard-grid";
import { loadDashboard } from "@/server/dashboard-widgets";
import { greeting } from "@/lib/dashboard";
import { LiveClock } from "@/components/live-clock";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Übersicht") };
}

export default async function Dashboard() {
  const tr = await getT();
  const user = await requireUser();
  const now = new Date();
  const { layout, hidden, available, reports, widgets, scope, scopeToggle } = await loadDashboard(user, now);
  const simple = !available.includes("zahlen");

  return (
    <>
      <DashboardGrid
        items={widgets}
        layout={layout}
        hidden={hidden}
        available={available}
        reports={reports}
        scope={scopeToggle ? scope : undefined}
        heading={
          <div>
            <LiveClock serverNow={now.getTime()} className="text-sm text-muted" />
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting(now, tr)}, {user.firstName}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {!simple ? tr("Dein Tag auf einen Blick") : can(user, "kalender.sehen") ? tr("Deine nächsten Termine") : tr("Öffentliche Termine")}
            </p>
          </div>
        }
      />
      {widgets.length === 0 && (
        <p className="text-sm text-muted">{tr("Alle Bereiche sind ausgeblendet. Über „Anpassen“ holst du sie zurück.")}</p>
      )}
    </>
  );
}
