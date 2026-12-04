import Link from "next/link";
import { Folder, FolderOpen, Search, Tag, Users, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee } from "@/server/access";
import { Badge, Card, EmptyState, Input, PageHeader, cn } from "@/components/ui";
import { FileIcon } from "@/components/file-icon";
import { fmt, formatBytes } from "@/lib/format";
import { UploadForm } from "./upload-form";

export const metadata = { title: "Dokumente" };

export default async function DocumentsPage({ searchParams }: PageProps<"/dokumente">) {
  const user = await requirePermission("dokumente.sehen");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const folder = typeof sp.ordner === "string" ? sp.ordner : null;
  const tag = typeof sp.tag === "string" ? sp.tag : null;

  // Alle sichtbaren Dokumente (nur Metadaten) für Ordner- und Schlagwortliste
  const all = await db.document.findMany({
    where: canSee(user, "dokumente"),
    select: { folder: true, tags: true },
  });
  const folders = [...new Set(all.map((d) => d.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
  const tags = [...new Set(all.flatMap((d) => d.tags))].sort((a, b) => a.localeCompare(b, "de"));

  const terms = q.split(/\s+/).filter(Boolean).slice(0, 5);
  const docs = await db.document.findMany({
    where: {
      AND: [
        canSee(user, "dokumente"),
        // Ordnerfilter schließt Unterordner ein
        folder !== null ? { OR: [{ folder }, { folder: { startsWith: `${folder}/` } }] } : {},
        tag ? { tags: { has: tag } } : {},
        ...terms.map((t) => ({
          OR: [
            { name: { contains: t, mode: "insensitive" as const } },
            { description: { contains: t, mode: "insensitive" as const } },
            { folder: { contains: t, mode: "insensitive" as const } },
            { tags: { has: t.toLowerCase() } },
          ],
        })),
      ],
    },
    include: { owner: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  const href = (p: { ordner?: string | null; tag?: string | null }) => {
    const s = new URLSearchParams();
    if (q) s.set("q", q);
    const o = p.ordner === undefined ? folder : p.ordner;
    const t = p.tag === undefined ? tag : p.tag;
    if (o !== null) s.set("ordner", o);
    if (t) s.set("tag", t);
    const str = s.toString();
    return `/dokumente${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Dokumente" description="Dateien ablegen, ordnen und wiederfinden." />

      <div className="mb-5 flex flex-col gap-3">
        {can(user, "dokumente.anlegen") && <UploadForm folders={folders} currentFolder={folder ?? ""} />}
        <form className="relative" role="search">
          {folder !== null && <input type="hidden" name="ordner" value={folder} />}
          {tag && <input type="hidden" name="tag" value={tag} />}
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input name="q" type="search" defaultValue={q} placeholder="Name, Beschreibung, Ordner oder Schlagwort suchen …" className="pl-9" aria-label="Dokumente suchen" />
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4">
          <div>
            <h2 className="mb-1 px-2 text-xs font-semibold tracking-wide text-muted uppercase">Ordner</h2>
            <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
              <Link href={href({ ordner: null })} className={cn("flex shrink-0 items-center gap-2 rounded-lg px-2 py-1.5 text-sm", folder === null ? "bg-accent-soft text-accent" : "hover:bg-surface-2")}>
                <FolderOpen className="size-4" /> Alle Dateien
              </Link>
              {folders.map((f) => (
                <Link
                  key={f}
                  href={href({ ordner: f })}
                  className={cn("flex shrink-0 items-center gap-2 rounded-lg px-2 py-1.5 text-sm", folder === f ? "bg-accent-soft text-accent" : "hover:bg-surface-2")}
                  style={{ paddingLeft: `${0.5 + (f.split("/").length - 1) * 0.75}rem` }}
                >
                  <Folder className="size-4 shrink-0" /> {f.split("/").at(-1)}
                </Link>
              ))}
            </nav>
          </div>
          {tags.length > 0 && (
            <div>
              <h2 className="mb-1 px-2 text-xs font-semibold tracking-wide text-muted uppercase">Schlagwörter</h2>
              <div className="flex flex-wrap gap-1.5 px-1">
                {tags.map((t) => (
                  <Link key={t} href={href({ tag: tag === t ? null : t })}>
                    <Badge tone={tag === t ? "accent" : "neutral"}>#{t}</Badge>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>

        <Card className="min-w-0">
          {docs.length === 0 ? (
            <EmptyState
              icon={<FileText className="size-8" />}
              title={q || folder || tag ? "Nichts gefunden" : "Noch keine Dokumente"}
              text={q || folder || tag ? "Passe Suche oder Filter an." : "Lade deine erste Datei hoch."}
            />
          ) : (
            <ul className="divide-y divide-border">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link href={`/dokumente/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                      <FileIcon mimeType={d.mimeType} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{d.name}</p>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        <span>{formatBytes(d.size)}</span>
                        <span>{fmt(d.createdAt, "d.M.yyyy")}</span>
                        {d.folder && (
                          <span className="inline-flex items-center gap-1">
                            <Folder className="size-3" /> {d.folder}
                          </span>
                        )}
                        {d.tags.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Tag className="size-3" /> {d.tags.join(", ")}
                          </span>
                        )}
                        {d.ownerId !== user.id && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" /> {d.owner.name}
                          </span>
                        )}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
