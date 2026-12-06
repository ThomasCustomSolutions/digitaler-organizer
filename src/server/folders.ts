import "server-only";
import { db } from "@/lib/db";
import { sameKey } from "@/server/duplicates";

/**
 * Ordnerbaum für Dokumente. Jeder Nutzer hat seinen eigenen Baum (beliebig tief),
 * Namen sind je Ebene eindeutig (ohne Groß-/Kleinschreibung). Pfade werden mit "/"
 * geschrieben, z. B. "Finanzen/Steuern 2026" (für Anzeige, API und Import).
 */
export type FolderRow = { id: string; name: string; parentId: string | null; ownerId: string };
export type FolderNode = FolderRow & { path: string; depth: number; children: FolderNode[] };

/** Ordnername säubern: keine Schrägstriche (die trennen Ebenen), höchstens 80 Zeichen. */
export function cleanFolderName(v: unknown) {
  return String(v ?? "")
    .replace(/[/\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** "Finanzen / Steuern 2026" -> ["Finanzen", "Steuern 2026"] */
export function splitPath(path: unknown) {
  return String(path ?? "")
    .split(/[/\\]+/)
    .map(cleanFolderName)
    .filter(Boolean)
    .slice(0, 12);
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "de", { sensitivity: "base", numeric: true });

/** Baum aus einer flachen Liste bauen (Kinder alphabetisch). */
export function buildTree(rows: FolderRow[]) {
  const nodes = new Map<string, FolderNode>(rows.map((r) => [r.id, { ...r, path: r.name, depth: 0, children: [] }]));
  const roots: FolderNode[] = [];
  for (const n of nodes.values()) {
    const p = n.parentId ? nodes.get(n.parentId) : null;
    if (p) p.children.push(n);
    else roots.push(n);
  }
  const walk = (list: FolderNode[], prefix: string, depth: number) => {
    list.sort(byName);
    for (const n of list) {
      n.path = prefix ? `${prefix}/${n.name}` : n.name;
      n.depth = depth;
      walk(n.children, n.path, depth + 1);
    }
  };
  walk(roots, "", 0);
  return { roots, byId: nodes };
}

/** Baum flach in Anzeige-Reihenfolge (für Auswahllisten). */
export function flatten(roots: FolderNode[]): FolderNode[] {
  return roots.flatMap((n) => [n, ...flatten(n.children)]);
}

/** Ordnerbaum eines Nutzers. */
export async function folderTree(ownerId: string) {
  const rows = await db.folder.findMany({ where: { ownerId }, select: { id: true, name: true, parentId: true, ownerId: true } });
  return buildTree(rows);
}

/** Pfade beliebiger Ordner (auch anderer Besitzer), z. B. für Listen mit geteilten Dateien. */
export async function folderPaths(folderIds: (string | null | undefined)[]) {
  const wanted = new Set(folderIds.filter((x): x is string => !!x));
  const out = new Map<string, string>();
  if (wanted.size === 0) return out;
  const owners = await db.folder.findMany({ where: { id: { in: [...wanted] } }, select: { ownerId: true }, distinct: ["ownerId"] });
  const rows = await db.folder.findMany({
    where: { ownerId: { in: owners.map((o) => o.ownerId) } },
    select: { id: true, name: true, parentId: true, ownerId: true },
  });
  const { byId } = buildTree(rows);
  for (const id of wanted) {
    const n = byId.get(id);
    if (n) out.set(id, n.path);
  }
  return out;
}

/** Alle Ordner-ids unterhalb (inklusive) eines Ordners. */
export function subtreeIds(node: FolderNode): string[] {
  return [node.id, ...node.children.flatMap(subtreeIds)];
}

/** Gibt es auf dieser Ebene schon einen Ordner mit dem Namen? Liefert ihn zurück. */
export async function siblingNamed(ownerId: string, parentId: string | null, name: string, exceptId?: string) {
  const rows = await db.folder.findMany({ where: { ownerId, parentId }, select: { id: true, name: true } });
  return rows.find((r) => r.id !== exceptId && sameKey(r.name) === sameKey(name)) ?? null;
}

/** Ordner-Pfad sicherstellen (fehlende Ebenen werden angelegt). Leerer Pfad = null (oberste Ebene). */
export async function ensureFolderPath(ownerId: string, path: unknown): Promise<string | null> {
  let parentId: string | null = null;
  for (const name of splitPath(path)) {
    const found = await siblingNamed(ownerId, parentId, name);
    parentId = found ? found.id : (await db.folder.create({ data: { name, parentId, ownerId } })).id;
  }
  return parentId;
}

/** Gehört der Ordner diesem Nutzer? Liefert die id oder null (= oberste Ebene). */
export async function ownFolderId(ownerId: string, folderId: unknown) {
  if (typeof folderId !== "string" || !folderId) return null;
  const f = await db.folder.findFirst({ where: { id: folderId, ownerId }, select: { id: true } });
  return f?.id ?? null;
}

/**
 * Ordner aus einem Formular: Feld "folderId" (vorhandener Ordner) und optional
 * "newFolder" (neuer Unterordner darin, wird angelegt bzw. wiederverwendet).
 */
export async function folderFromForm(ownerId: string, formData: FormData) {
  const parent = await ownFolderId(ownerId, formData.get("folderId"));
  const name = cleanFolderName(formData.get("newFolder"));
  if (!name) return parent;
  const found = await siblingNamed(ownerId, parent, name);
  return found ? found.id : (await db.folder.create({ data: { name, parentId: parent, ownerId } })).id;
}

/** Auswahl-Liste für Ordner-Felder (eigener Baum, flach mit Tiefe). */
export async function folderChoices(ownerId: string) {
  return flatten((await folderTree(ownerId)).roots).map((n) => ({ id: n.id, name: n.name, depth: n.depth, path: n.path }));
}
export type FolderChoice = Awaited<ReturnType<typeof folderChoices>>[number];
