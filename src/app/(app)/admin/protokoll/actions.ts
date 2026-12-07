"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { ACTIONS, AREAS, logActivity } from "@/server/activity";

/**
 * Protokolleinträge löschen (nur Admins): markierte Einträge oder alle Treffer eines Filters.
 * Das Löschen selbst wird nur als Anzahl protokolliert, ohne Titel der gelöschten Einträge.
 */
export async function deleteLogEntries(formData: FormData) {
  const admin = await requireAdmin();
  const back = String(formData.get("zurueck") ?? "/admin/protokoll");
  const safeBack = back.startsWith("/admin/protokoll") ? back : "/admin/protokoll";
  let count = 0;

  if (formData.get("alle") === "1") {
    const area = z.enum(Object.keys(AREAS) as [string, ...string[]]).safeParse(formData.get("bereich"));
    const action = z.enum(Object.keys(ACTIONS) as [string, ...string[]]).safeParse(formData.get("aktion"));
    const userId = String(formData.get("nutzer") ?? "");
    const q = String(formData.get("q") ?? "").trim().slice(0, 100);
    // Ohne Filter nie das ganze Protokoll löschen
    if (!area.success && !action.success && !userId && !q) redirect(safeBack);
    const res = await db.activityLog.deleteMany({
      where: {
        ...(area.success && { area: area.data }),
        ...(action.success && { action: action.data }),
        ...(userId && { userId }),
        ...(q && {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { actorName: { contains: q, mode: "insensitive" as const } },
          ],
        }),
      },
    });
    count = res.count;
  } else {
    const ids = formData.getAll("id").map(String).filter(Boolean).slice(0, 500);
    if (ids.length) count = (await db.activityLog.deleteMany({ where: { id: { in: ids } } })).count;
  }

  if (count)
    await logActivity({ actor: admin, action: "protokoll_bereinigt", area: "nutzer", title: `${count} Protokolleinträge` });
  revalidatePath("/admin/protokoll");
  redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}geloescht=${count}`);
}
