import { getT } from "@/server/i18n";
import Link from "next/link";
import { ChevronRight, FileText, FolderTree as TreeIcon, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSeeDocument } from "@/server/access";
import { buildTree, flatten, folderPaths, subtreeIds, type FolderNode } from "@/server/folders";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { UploadForm } from "./upload-form";
import { TriggerButton } from "@/components/trigger-button";
import { FolderTree, type TreeNode } from "./folder-dnd";
import { DocList, FolderActions, type DocRow } from "./doc-list";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Dokumente") };
}

/**
 * Dokumente im Ordnerbaum. ?ordner= ist die id eines eigenen Ordners, "ablage" (oberste
 * Ebene von „Meine Dokumente“), "fueralle" (Ablage „Für alle“), "geteilt" (Dateien
 * anderer, die mit mir geteilt sind) oder fehlt (alle Dateien flach). ?vorlagen zeigt die zentralen Vorlagen.
 */
export default async function DocumentsPage({ searchParams }: PageProps<"/dokumente">) {
  const tr = await getT();
  const user = await requirePermission("dokumente.sehen");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const templates = "vorlagen" in sp;
  const tag = typeof sp.tag === "string" ? sp.tag : null;
  const canTemplates = can(user, "vorlagen");
  const canCreate = can(user, "dokumente.anlegen");

  const [folderRows, all, templateCount] = await Promise.all([
    db.folder.findMany({ where: { ownerId: user.id }, select: { id: true, name: true, parentId: true, ownerId: true } }),
    // Alle sichtbaren Dokumente (nur Metadaten) für Zähler und Schlagwörter
    db.document.findMany({ where: { AND: [canSeeDocument(user), { isTemplate: false }] }, select: { folderId: true, tags: true, ownerId: true, forAll: true } }),
    db.document.count({ where: { isTemplate: true } }),
  ]);
  const { roots, byId } = buildTree(folderRows);
  const rawOrdner = typeof sp.ordner === "string" ? sp.ordner : null;
  // Alte Links (?ordner= leer) zeigen die oberste Ebene
  const ordner = templates ? "vorlagen" : rawOrdner === "" ? "ablage" : rawOrdner;
  const current: FolderNode | null = ordner && byId.has(ordner) ? byId.get(ordner)! : null;
  const view: "alle" | "ablage" | "fueralle" | "geteilt" | "ordner" | "vorlagen" = templates
    ? "vorlagen"
    : current
      ? "ordner"
      : ordner === "ablage" || ordner === "geteilt" || ordner === "fueralle"
        ? ordner
        : "alle";

  // Zähler je Ordner (direkt und mit Unterordnern) für eigene Dateien
  const direct = new Map<string, number>();
  let loose = 0;
  let shared = 0;
  let forAllCount = 0;
  for (const d of all) {
    if (d.forAll) forAllCount++;
    else if (d.ownerId !== user.id) shared++;
    else if (d.folderId) direct.set(d.folderId, (direct.get(d.folderId) ?? 0) + 1);
    else loose++;
  }
  const toTree = (n: FolderNode): TreeNode => {
    const children = n.children.map(toTree);
    const count = direct.get(n.id) ?? 0;
    return { id: n.id, name: n.name, count, total: count + children.reduce((a, c) => a + c.total, 0), children };
  };
  const tree = roots.map(toTree);
  const totals = new Map<string, number>();
  const collect = (n: TreeNode) => {
    totals.set(n.id, n.total);
    n.children.forEach(collect);
  };
  tree.forEach(collect);
  const tags = [...new Set(all.flatMap((d) => d.tags))].sort((a, b) => a.localeCompare(b, "de"));

  const terms = q.split(/\s+/).filter(Boolean).slice(0, 5);
  const searching = terms.length > 0 || !!tag;
  // Bei einer Suche im Ordner zählen auch die Unterordner mit
  const scope =
    view === "vorlagen"
      ? { isTemplate: true }
      : {
          AND: [
            canSeeDocument(user),
            { isTemplate: false },
            view === "ablage" ? (searching ? { ownerId: user.id, forAll: false } : { ownerId: user.id, folderId: null, forAll: false }) : {},
            view === "fueralle" ? { forAll: true } : {},
            view === "geteilt" ? { ownerId: { not: user.id }, forAll: false } : {},
            view === "ordner" ? { folderId: searching ? { in: subtreeIds(current!) } : current!.id } : {},
          ],
        };
  const docs = await db.document.findMany({
    where: {
      AND: [
        scope,
        tag ? { tags: { has: tag } } : {},
        ...terms.map((t) => ({
          OR: [
            { name: { contains: t, mode: "insensitive" as const } },
            { description: { contains: t, mode: "insensitive" as const } },
            { folder: { name: { contains: t, mode: "insensitive" as const } } },
            { tags: { has: t.toLowerCase() } },
          ],
        })),
      ],
    },
    include: { owner: { select: { name: true } } },
    orderBy: view === "alle" || view === "geteilt" || searching ? { createdAt: "desc" } : { name: "asc" },
  });
  const paths = await folderPaths(docs.map((d) => d.folderId));

  const base = (p: Record<string, string | null>) => {
    const s = new URLSearchParams();
    if (q) s.set("q", q);
    for (const [k, v] of Object.entries(p)) if (v !== null) s.set(k, v);
    if (tag && !("tag" in p)) s.set("tag", tag);
    const str = s.toString();
    return `/dokumente${str ? `?${str}` : ""}`;
  };
  const hrefFor: Record<string, string> = {
    alle: base({}),
    ablage: base({ ordner: "ablage" }),
    geteilt: base({ ordner: "geteilt" }),
    fueralle: base({ ordner: "fueralle" }),
    vorlagen: "/dokumente?vorlagen",
  };
  for (const id of byId.keys()) hrefFor[id] = base({ ordner: id });
  const choices = flatten(roots).map((n) => ({ id: n.id, name: n.name, depth: n.depth, path: n.path }));
  const ancestors: string[] = [];
  for (let n = current; n; n = n.parentId ? (byId.get(n.parentId) ?? null) : null) ancestors.unshift(n.id);

  const subfolders =
    searching || !(view === "ablage" || view === "ordner")
      ? []
      : (view === "ablage" ? roots : current!.children).map((c) => ({ id: c.id, name: c.name, total: totals.get(c.id) ?? 0, href: hrefFor[c.id] }));
  const rows: DocRow[] = docs.map((d) => ({
    id: d.id,
    name: d.name,
    mimeType: d.mimeType,
    size: tr.bytes(d.size),
    date: tr.fmt(d.createdAt, "d.M.yyyy"),
    path: d.folderId ? (paths.get(d.folderId) ?? null) : null,
    tags: d.tags,
    owner: d.ownerId !== user.id && view !== "vorlagen" ? d.owner.name : null,
    own: d.ownerId === user.id && !d.isTemplate,
    forAll: d.forAll,
  }));

  const title =
    view === "vorlagen" ? tr("Vorlagen") : view === "ordner" ? current!.name : view === "ablage" ? tr("Meine Dokumente") : view === "fueralle" ? tr("Für alle") : view === "geteilt" ? tr("Mit mir geteilt") : tr("Dokumente");
  const zipUrl =
    view === "ordner" ? `/api/dokumente/zip?ordner=${current!.id}` : view === "ablage" && (loose > 0 || roots.length > 0) ? "/api/dokumente/zip?ordner=ablage" : null;

  return (
    <>
      <PageHeader
        title={title}
        description={
          view === "vorlagen"
            ? tr("Zentrale Vorlagen für alle")
            : view === "ablage"
              ? tr("Deine eigenen Dateien und Ordner")
              : view === "fueralle"
                ? tr("Dateien für alle Nutzer")
                : view === "geteilt"
                ? tr("Dateien, die andere mit dir teilen")
                : view === "ordner"
                  ? tr("Dateien in diesem Ordner")
                  : tr("Dateien ablegen und wiederfinden")
        }
        primary={
          (templates ? canTemplates : canCreate) && (
            <TriggerButton event="neues-dokument">
              <Plus className="size-4" /> {templates ? tr("Neue Vorlage") : tr("Neues Dokument")}
            </TriggerButton>
          )
        }
      />

      <div className="mb-5 flex flex-col gap-3">
        {(templates ? canTemplates : canCreate) && <UploadForm folders={choices} currentFolder={current?.id ?? ""} template={templates} forAll={view === "fueralle"} />}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4">
          {/* Handy: Baum zum Aufklappen, damit die Liste oben bleibt */}
          <details className="group rounded-xl border border-border bg-surface lg:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-medium">
              <TreeIcon className="size-4 text-muted" /> {tr("Ordnerbaum")}
              <ChevronRight className="ml-auto size-4 transition-transform group-open:rotate-90" />
            </summary>
            <div className="border-t border-border p-2">
              <FolderTree roots={tree} current={view === "ordner" ? current!.id : view === "alle" ? null : view} ancestors={ancestors} looseCount={loose} forAllCount={forAllCount} sharedCount={shared} templateCount={templateCount} hrefFor={hrefFor} canMove={false} />
            </div>
          </details>
          <div className="hidden lg:block">
            <FolderTree roots={tree} current={view === "ordner" ? current!.id : view === "alle" ? null : view} ancestors={ancestors} looseCount={loose} forAllCount={forAllCount} sharedCount={shared} templateCount={templateCount} hrefFor={hrefFor} canMove={canCreate} />
          </div>
          {tags.length > 0 && !templates && (
            <div className="hidden lg:block">
              <h2 className="mb-1 px-2 text-xs font-semibold tracking-wide text-muted uppercase">{tr("Schlagwörter")}</h2>
              <div className="flex flex-wrap gap-1.5 px-1">
                {tags.map((t) => (
                  <Link key={t} href={base({ ordner: ordner === "vorlagen" ? null : ordner, tag: tag === t ? null : t })}>
                    <Badge tone={tag === t ? "accent" : "neutral"}>#{t}</Badge>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>

        <Card className="min-w-0">
          {(view === "ordner" || view === "ablage") && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
              <nav aria-label={tr("Pfad")} className="flex w-full min-w-0 flex-wrap items-center gap-1 text-sm sm:w-auto sm:flex-1">
                <Link href={hrefFor.ablage} className={view === "ablage" ? "font-semibold" : "text-muted hover:text-text"}>
                  {tr("Meine Dokumente")}
                </Link>
                {ancestors.map((id) => (
                  <span key={id} className="inline-flex min-w-0 items-center gap-1">
                    <ChevronRight className="size-3.5 shrink-0 text-muted" />
                    <Link href={hrefFor[id]} className={id === current?.id ? "truncate font-semibold" : "truncate text-muted hover:text-text"}>
                      {byId.get(id)!.name}
                    </Link>
                  </span>
                ))}
              </nav>
              <FolderActions
                folder={current ? { id: current.id, name: current.name, parentId: current.parentId } : null}
                folders={choices}
                zipUrl={zipUrl}
                canEdit={canCreate}
              />
            </div>
          )}
          {docs.length === 0 && subfolders.length === 0 ? (
            <EmptyState
              icon={<FileText className="size-8" />}
              title={searching ? tr("Nichts gefunden") : view === "vorlagen" ? tr("Noch keine Vorlagen") : view === "ordner" ? tr("Dieser Ordner ist leer") : tr("Noch keine Dokumente")}
              text={
                searching
                  ? tr("Passe Suche oder Filter an.")
                  : view === "vorlagen"
                    ? canTemplates
                      ? tr("Lade die erste Vorlage hoch, sie ist dann für alle sichtbar.")
                      : tr("Vorlagen werden von Admins gepflegt.")
                    : view === "ordner"
                      ? tr("Lade Dateien hoch oder ziehe welche hierher.")
                      : view === "fueralle"
                        ? tr("Hier liegt noch nichts. Wähle beim Hochladen die Ablage „Für alle“.")
                      : tr("Lade deine erste Datei hoch.")
              }
            />
          ) : (
            <DocList docs={rows} subfolders={subfolders} folders={choices} canMove={canCreate && view !== "vorlagen"} showPath={view === "alle" || view === "geteilt" || searching} />
          )}
        </Card>
      </div>
    </>
  );
}
