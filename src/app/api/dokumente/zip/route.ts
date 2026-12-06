import { db } from "@/lib/db";
import { getActor } from "@/lib/session";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import { buildTree, folderPaths, subtreeIds } from "@/server/folders";
import { createZip, uniqueName } from "@/server/zip";
import { logActivity } from "@/server/activity";

const MAX_FILES = 300;
const MAX_BYTES = 300 * 1024 * 1024;

/**
 * Mehrere Dateien als ZIP: ?ids=a,b,c (markierte Dateien) oder ?ordner=<id>|ablage
 * (ganzer Ordner mit Unterordnern, Struktur bleibt im ZIP erhalten).
 * Es landen nur Dateien im ZIP, die der Nutzer sehen darf.
 */
export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor) return new Response("Nicht angemeldet", { status: 401 });
  const sp = new URL(request.url).searchParams;
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean).slice(0, MAX_FILES);
  const ordner = sp.get("ordner");

  let where: object;
  let base = "";
  let zipName = "Dokumente";
  if (ordner) {
    const rows = await db.folder.findMany({ where: { ownerId: actor.id }, select: { id: true, name: true, parentId: true, ownerId: true } });
    const { byId } = buildTree(rows);
    if (ordner === "ablage") {
      where = { ownerId: actor.id, isTemplate: false };
      zipName = "Meine Dokumente";
    } else {
      const node = byId.get(ordner);
      if (!node) return new Response("Nicht gefunden", { status: 404 });
      where = { ownerId: actor.id, folderId: { in: subtreeIds(node) } };
      base = node.path.includes("/") ? node.path.slice(0, node.path.lastIndexOf("/") + 1) : "";
      zipName = node.name;
    }
  } else if (ids.length) where = { id: { in: ids } };
  else return new Response("Keine Dateien gewählt", { status: 400 });

  const docs = await db.document.findMany({
    where: { AND: [where, canSeeDocument(actor)] },
    select: { id: true, name: true, storageKey: true, size: true, folderId: true, ownerId: true, updatedAt: true },
    orderBy: { name: "asc" },
    take: MAX_FILES,
  });
  if (docs.length === 0) return new Response("Nicht gefunden", { status: 404 });
  if (docs.reduce((a, d) => a + d.size, 0) > MAX_BYTES)
    return new Response("Zu viele Daten für ein ZIP (höchstens 300 MB). Bitte weniger Dateien auswählen.", { status: 413 });

  // Bei Ordner-Downloads bleibt die Ordnerstruktur erhalten, bei Einzelauswahl liegt alles flach
  const paths = ordner ? await folderPaths(docs.map((d) => d.folderId)) : new Map<string, string>();
  const used = new Set<string>();
  const files = [];
  for (const d of docs) {
    const data = await storage.get(d.storageKey, d.id);
    if (!data) continue;
    const folder = d.folderId && paths.get(d.folderId) ? `${paths.get(d.folderId)!.slice(base.length)}/` : "";
    files.push({ name: uniqueName(used, `${folder}${d.name}`), data, date: d.updatedAt });
  }
  const zip = createZip(files);
  await logActivity({ actor, action: "heruntergeladen", area: "dokumente", title: `${zipName}.zip (${files.length})` });
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zip.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${zipName}.zip`)}`,
      "Cache-Control": "private, max-age=0",
    },
  });
}
