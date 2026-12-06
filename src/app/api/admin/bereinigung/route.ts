import { getActor } from "@/lib/session";
import { backupPurge, collectPurge } from "@/server/purge";
import { logActivity } from "@/server/activity";

/** Sicherung (JSON) aller Daten und Spuren der Konten aus ?ids=a,b,c, bevor sie entfernt werden. Nur Admins. */
export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor) return new Response("Nicht angemeldet", { status: 401 });
  if (actor.role !== "admin") return new Response("Nur für Administratoren", { status: 403 });
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 50);
  const data = await collectPurge(ids, actor.id);
  if (!data.users.length) return new Response("Keine Konten gewählt", { status: 400 });
  const backup = await backupPurge(data);
  await logActivity({ actor, action: "exportiert", area: "nutzer", title: `Sicherung vor Bereinigung: ${data.users.length} Konten` });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="sicherung-bereinigung-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
}
