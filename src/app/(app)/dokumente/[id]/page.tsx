import { getT } from "@/server/i18n";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { notFound } from "next/navigation";
import { Copy, Download, ExternalLink, Folder, Globe, LayoutTemplate, ListTodo, Pencil, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee, canSeeDocument, canShare, permissionOf, type Permission } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { Badge, buttonClass, Card, PageHeader } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { FileIcon } from "@/components/file-icon";
import { storage } from "@/server/storage";
import { decodeText, isCsvFile, isTextFile, TextPreview } from "@/components/text-preview";
import { isMarkdownFile } from "@/components/markdown";
import { copyTemplate, deleteDocument } from "../actions";
import { DocumentForm } from "./document-form";
import { LinkedEvents } from "@/components/linked-events";
import { DetailShell } from "@/components/detail-shell";
import { backFrom } from "@/lib/back";
import { folderChoices, folderPaths } from "@/server/folders";
import { TextEditor } from "./text-editor";
import { NewVersionButton, VersionHistory } from "./versions";
import { listVersions, MAX_VERSIONS } from "@/server/documents";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Dokument") };
}

export default async function DocumentPage({ params, searchParams }: PageProps<"/dokumente/[id]">) {
  const tr = await getT();
  const user = await requirePermission("dokumente.sehen");
  const { id } = await params;
  const sp = await searchParams;
  const d = await db.document.findFirst({
    where: { AND: [{ id }, canSeeDocument(user)] },
    include: {
      shares: true,
      owner: { select: { name: true } },
      todos: { where: { list: canSee(user, "aufgaben") }, select: { id: true, title: true, list: { select: { name: true } } } },
    },
  });
  if (!d) notFound();

  // Vorlagen: nur mit Recht "vorlagen" änderbar, nie einzeln freigegeben (sind für alle sichtbar)
  const permission: Permission = d.isTemplate ? (can(user, "vorlagen") ? "owner" : "read") : permissionOf(d, user, "dokumente");
  const share = !d.isTemplate && canShare(d, user, "dokumente");
  const otherUsers = share ? await listOtherUsers(d.ownerId) : [];
  const own = d.ownerId === user.id && !d.isTemplate;
  const [folders, paths] = await Promise.all([own ? folderChoices(user.id) : null, folderPaths([d.folderId])]);
  const versions = await listVersions(d.id);
  const folderPath = d.folderId ? (paths.get(d.folderId) ?? "") : "";
  const fileUrl = `/api/dokumente/${d.id}`;
  const isImage = /^image\/(png|jpe?g|gif|webp)$/.test(d.mimeType);
  const isPdf = d.mimeType === "application/pdf";
  const isText = !isImage && !isPdf && isTextFile(d.mimeType, d.name);
  const textContent = isText ? await storage.get(d.storageKey, d.id) : null;
  const preview = textContent ? decodeText(textContent) : null;
  // Text, Markdown und CSV lassen sich direkt bearbeiten (z. B. Protokolle)
  const editable = isText && permission !== "read" && /^text\/(plain|markdown|csv)$/.test(d.mimeType) && (preview ? !preview.truncated : true);
  const editing = editable && "bearbeiten" in sp;
  // Markdown (z. B. Protokolle) formatiert anzeigen, ?quelltext zeigt den reinen Text
  const isMd = isText && isMarkdownFile(d.mimeType, d.name);
  const showSource = "quelltext" in sp;
  const withBack = (extra: string) => {
    const q = [extra, sp.zurueck ? `zurueck=${encodeURIComponent(String(sp.zurueck))}` : ""].filter(Boolean).join("&");
    return `/dokumente/${d.id}${q ? `?${q}` : ""}`;
  };
  const backHref = backFrom(
    sp.zurueck,
    d.isTemplate ? "/dokumente?vorlagen" : d.forAll ? "/dokumente?ordner=fueralle" : own ? `/dokumente?ordner=${d.folderId ?? "ablage"}` : "/dokumente?ordner=geteilt",
  );

  return (
    <DetailShell backHref={backHref} className="max-w-3xl">
      <PageHeader
        title={d.name}
        description={tr("{v0}{v1} · hochgeladen am {v2}{v3}", { v0: d.isTemplate ? tr("Vorlage · ") : d.forAll ? tr("Für alle · ") : "", v1: tr.bytes(d.size), v2: tr.fmt(d.createdAt, "d. MMMM yyyy"), v3: d.ownerId !== user.id ? ` von ${d.owner.name}` : "" })}
        action={
          <div className="flex flex-wrap gap-2">
            {editable && !editing && (
              <Link href={`/dokumente/${d.id}?bearbeiten${sp.zurueck ? `&zurueck=${encodeURIComponent(String(sp.zurueck))}` : ""}`} className={buttonClass("primary", "sm")}>
                <Pencil className="size-4" /> {tr("Text bearbeiten")}
              </Link>
            )}
            {permission !== "read" && !editing && <NewVersionButton id={d.id} name={d.name} version={d.version} />}
            {(isImage || isPdf || isText) && (
              <a href={fileUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                <ExternalLink className="size-4" /> {tr("Öffnen")}</a>
            )}
            <a href={`${fileUrl}?download`} className={buttonClass("secondary", "sm")}>
              <Download className="size-4" /> {tr("Herunterladen")}</a>
            {d.isTemplate && can(user, "dokumente.anlegen") && (
              <form action={copyTemplate.bind(null, d.id)}>
                <button className={buttonClass("primary", "sm")}>
                  <Copy className="size-4" /> {tr("In meine Dokumente kopieren")}</button>
              </form>
            )}
            {share && <ShareDialog type="document" id={d.id} path={`/dokumente/${d.id}`} users={otherUsers} shares={d.shares} />}
            {permission === "owner" && (
              <>
                <form action={deleteDocument.bind(null, d.id)}>
                  <ConfirmButton confirm={tr("Dieses Dokument endgültig löschen?")} variant="danger" size="sm" aria-label={tr("Dokument löschen")}>
                    <Trash2 className="size-4" />
                  </ConfirmButton>
                </form>
              </>
            )}
          </div>
        }
      />

      <div className="grid gap-5">
        <Card className="overflow-hidden">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl} alt={d.name} className="max-h-[60vh] w-full bg-surface-2 object-contain" />
          ) : isPdf ? (
            <iframe src={fileUrl} title={d.name} className="hidden h-[60vh] w-full md:block" />
          ) : editing ? (
            <TextEditor id={d.id} initial={preview?.text ?? ""} doneHref={`/dokumente/${d.id}${sp.zurueck ? `?zurueck=${encodeURIComponent(String(sp.zurueck))}` : ""}`} />
          ) : preview ? (
            <>
              {isMd && (
                <div className="flex justify-end border-b border-border px-3 py-2">
                  <div className="flex rounded-lg border border-border bg-surface p-0.5 text-sm" role="group" aria-label={tr("Darstellung")}>
                    <Link
                      href={withBack("")}
                      replace
                      aria-current={!showSource ? "page" : undefined}
                      className={!showSource ? "rounded-md bg-accent-soft px-2 py-0.5 text-accent" : "rounded-md px-2 py-0.5 text-muted hover:text-text"}
                    >
                      {tr("Formatiert")}
                    </Link>
                    <Link
                      href={withBack("quelltext")}
                      replace
                      aria-current={showSource ? "page" : undefined}
                      className={showSource ? "rounded-md bg-accent-soft px-2 py-0.5 text-accent" : "rounded-md px-2 py-0.5 text-muted hover:text-text"}
                    >
                      {tr("Quelltext")}
                    </Link>
                  </div>
                </div>
              )}
              <TextPreview text={preview.text} truncated={preview.truncated} csv={isCsvFile(d.mimeType, d.name)} markdown={isMd && !showSource} />
            </>
          ) : null}
          {!isImage && !preview && !editing && (
            <div className={isPdf ? "flex items-center gap-3 p-5 md:hidden" : "flex items-center gap-3 p-5"}>
              <span className="grid size-12 place-items-center rounded-lg bg-surface-2 text-muted">
                <FileIcon mimeType={d.mimeType} className="size-6" />
              </span>
              <p className="text-sm text-muted">{tr("Keine Vorschau verfügbar. Nutze „Öffnen“ oder „Herunterladen“.")}</p>
            </div>
          )}
        </Card>

        {!editing && <Card className="p-5">
          {permission === "read" ? (
            <dl className="grid gap-3 text-sm">
              <div className="flex items-center gap-2">
                {d.isTemplate ? (
                  <>
                    <LayoutTemplate className="size-4 text-muted" /> {tr("Zentrale Vorlage")}</>
                ) : d.forAll ? (
                  <>
                    <Globe className="size-4 text-muted" /> {tr("Für alle")}</>
                ) : (
                  <>
                    <Folder className="size-4 text-muted" /> {folderPath ? folderPath.replaceAll("/", " › ") : d.ownerId === user.id ? tr("Meine Dokumente") : tr("Ablage von {name}", { name: d.owner.name })}
                  </>
                )}
              </div>
              {d.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {d.tags.map((t) => (
                    <Badge key={t}>#{t}</Badge>
                  ))}
                </div>
              )}
              {d.description && <p className="whitespace-pre-wrap">{d.description}</p>}
              <Badge className="self-start">{tr("nur lesen")}</Badge>
            </dl>
          ) : (
            <DocumentForm
              id={d.id}
              folders={folders}
              template={d.isTemplate}
              values={{ name: d.name, description: d.description ?? "", folderId: d.folderId, tags: d.tags.join(", "), forAll: d.forAll }}
            />
          )}
        </Card>}

        {!editing && (permission !== "read" || versions.length > 0) && (
          <VersionHistory
            id={d.id}
            max={MAX_VERSIONS}
            canRestore={permission !== "read"}
            current={{
              version: d.version,
              name: d.name,
              size: tr.bytes(d.size),
              uploaded: tr.fmt(d.fileUpdatedAt ?? d.createdAt, "d. MMM yyyy, HH:mm"),
              by: d.fileUpdatedBy ?? d.owner.name,
            }}
            versions={versions.map((v) => ({
              id: v.id,
              version: v.version,
              name: v.name,
              size: tr.bytes(v.size),
              uploaded: tr.fmt(v.uploadedAt, "d. MMM yyyy, HH:mm"),
              by: v.uploadedBy,
            }))}
          />
        )}

        {d.todos.length > 0 && (
          <Card className="p-5">
            <h2 className="mb-2 font-semibold">{tr("Angehängt an Aufgaben")}</h2>
            <ul className="flex flex-col gap-1 text-sm">
              {d.todos.map((t) => (
                <li key={t.id}>
                  <Link href={`/aufgaben/${t.id}`} className="inline-flex items-center gap-2 hover:underline">
                    <ListTodo className="size-4 text-muted" /> {t.title} <span className="text-muted">· {t.list.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <LinkedEvents user={user} link={{ documents: { some: { id: d.id } } }} newHref={`/kalender/neu?dokument=${d.id}`} />
      </div>
    </DetailShell>
  );
}
