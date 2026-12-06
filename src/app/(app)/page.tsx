import { getT } from "@/server/i18n";
import { can, requireUser } from "@/lib/session";
import { DashboardCustomizer } from "@/components/dashboard-customizer";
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
  const { layout, hidden, available, widgets } = await loadDashboard(user, now);
  const simple = !available.includes("zahlen");

  return (
    <>
      <DashboardGrid
        items={widgets}
        layout={layout}
        customizer={<DashboardCustomizer hidden={hidden} available={available} />}
        heading={
          <div>
            <LiveClock serverNow={now.getTime()} className="text-sm text-muted" />
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting(now, tr)}, {user.firstName}
            </h1>
            {simple && (
              <p className="mt-1 text-sm text-muted">
                {can(user, "kalender.sehen") ? tr("Hier siehst du deine nächsten Termine.") : tr("Du siehst die öffentlichen Termine.")}
              </p>
            )}
          </div>
        }
      />
      {widgets.length === 0 && (
        <p className="text-sm text-muted">{tr("Alle Bereiche sind ausgeblendet. Über „Anpassen“ holst du sie zurück.")}</p>
      )}
    </>
  );
}
