import { getT } from "@/server/i18n";
import { requireUser } from "@/lib/session";
import { loadDashboard } from "@/server/dashboard-widgets";
import { BigScreen } from "@/components/big-screen";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Big Screen") };
}

/**
 * Big-Screen-Dashboard: alle eingeblendeten Bereiche im Vollbild, ohne Navigation,
 * mit großer Schrift und automatischer Aktualisierung (z. B. für einen Fernseher im Büro).
 */
export default async function BigScreenPage() {
  const user = await requireUser();
  const now = new Date();
  const { widgets } = await loadDashboard(user, now, true);
  const top = widgets.filter((w) => w.key === "tag" || w.key === "zahlen");
  const rest = widgets.filter((w) => w.key !== "tag" && w.key !== "zahlen");
  return <BigScreen name={user.name.split(" ")[0]} serverNow={now.getTime()} top={top} rest={rest} />;
}
