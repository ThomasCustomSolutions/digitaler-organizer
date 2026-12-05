import { can, requireUser } from "@/lib/session";
import { fmt } from "@/lib/format";
import { DashboardCustomizer } from "@/components/dashboard-customizer";
import { DashboardGrid } from "@/components/dashboard-grid";
import { loadDashboard } from "@/server/dashboard-widgets";
import { greeting } from "@/lib/dashboard";

export const metadata = { title: "Übersicht" };

export default async function Dashboard() {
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
            <p className="text-sm text-muted">{fmt(now, "EEEE, d. MMMM yyyy")}</p>
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting(now)}, {user.name.split(" ")[0]}
            </h1>
            {simple && (
              <p className="mt-1 text-sm text-muted">
                {can(user, "kalender.sehen") ? "Hier siehst du deine nächsten Termine." : "Du siehst die öffentlichen Termine."}
              </p>
            )}
          </div>
        }
      />
      {widgets.length === 0 && (
        <p className="text-sm text-muted">Alle Bereiche sind ausgeblendet. Über „Anpassen“ holst du sie zurück.</p>
      )}
    </>
  );
}
