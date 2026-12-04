import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, Folder, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { canSee, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { Badge, buttonClass, Card, PageHeader } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { FileIcon } from "@/components/file-icon";
import { fmt, formatBytes } from "@/lib/format";
import { storage } from "@/server/storage";
import { decodeText, isCsvFile, isTextFile, TextPreview } from "@/components/text-preview";
import { deleteDocument } from "../actions";
import { DocumentForm } from "./document-form";
import { LinkedEvents } from "@/components/linked-events";

export const metadata = { title: "Dokument" };

export default async function DocumentPage({ params }: PageProps<"/dokumente/[id]">) {
  const user = await requirePermission("dokumente.sehen");
  const { id } = await params;
  const d = await db.document.findFirst({
    where: { id, ...canSee(user, "dokumente") },
    include: { shares: true, owner: { select: { name: true } } },
  });
  if (!d) notFound();

  const permission = permissionOf(d, user, "dokumente");
  const share = canShare(d, user, "dokumente");
  const otherUsers = share ? await listOtherUsers(d.ownerId) : [];
  const folders = [
    ...new Set(
      (await db.document.findMany({ where: canSee(user, "dokumente"), select: { folder: true }, distinct: ["folder"] }))
        .map((x) => x.folder)
        .filter(Boolean),
    ),
  ];
  const fileUrl = `/api/dokumente/${d.id}`;
  const isImage = /^image\/(png|jpe?g|gif|webp)$/.test(d.mimeType);
  const isPdf = d.mimeType === "application/pdf";
  const isText = !isImage && !isPdf && isTextFile(d.mimeType, d.name);
  const textContent = isText ? await storage.get(d.storageKey, d.id) : null;
  const preview = textContent ? decodeText(textContent) : null;

  return (
    <div className="max-w-3xl">
      <Link href={`/dokumente${d.folder ? `?ordner=${encodeURIComponent(d.folder)}` : ""}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> Zurück
      </Link>
      <PageHeader
        title={d.name}
        description={`${formatBytes(d.size)} · hochgeladen am ${fmt(d.createdAt, "d. MMMM yyyy")}${d.ownerId !== user.id ? ` von ${d.owner.name}` : ""}`}
        action={
          <div className="flex flex-wrap gap-2">
            {(isImage || isPdf || isText) && (
              <a href={fileUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                <ExternalLink className="size-4" /> Öffnen
              </a>
            )}
            <a href={`${fileUrl}?download`} className={buttonClass("secondary", "sm")}>
              <Download className="size-4" /> Herunterladen
            </a>
            {share && <ShareDialog type="document" id={d.id} path={`/dokumente/${d.id}`} users={otherUsers} shares={d.shares} />}
            {permission === "owner" && (
              <>
                <form action={deleteDocument.bind(null, d.id)}>
                  <ConfirmButton confirm="Dieses Dokument endgültig löschen?" variant="danger" size="sm" aria-label="Dokument löschen">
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
          ) : preview ? (
            <TextPreview text={preview.text} truncated={preview.truncated} csv={isCsvFile(d.mimeType, d.name)} />
          ) : null}
          {!isImage && !preview && (
            <div className={isPdf ? "flex items-center gap-3 p-5 md:hidden" : "flex items-center gap-3 p-5"}>
              <span className="grid size-12 place-items-center rounded-lg bg-surface-2 text-muted">
                <FileIcon mimeType={d.mimeType} className="size-6" />
              </span>
              <p className="text-sm text-muted">Keine Vorschau verfügbar. Nutze „Öffnen“ oder „Herunterladen“.</p>
            </div>
          )}
        </Card>

        <Card className="p-5">
          {permission === "read" ? (
            <dl className="grid gap-3 text-sm">
              <div className="flex items-center gap-2">
                <Folder className="size-4 text-muted" /> {d.folder || "Oberste Ebene"}
              </div>
              {d.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {d.tags.map((t) => (
                    <Badge key={t}>#{t}</Badge>
                  ))}
                </div>
              )}
              {d.description && <p className="whitespace-pre-wrap">{d.description}</p>}
              <Badge className="self-start">nur lesen</Badge>
            </dl>
          ) : (
            <DocumentForm
              id={d.id}
              folders={folders}
              values={{ name: d.name, description: d.description ?? "", folder: d.folder, tags: d.tags.join(", ") }}
            />
          )}
        </Card>

        <LinkedEvents user={user} link={{ documents: { some: { id: d.id } } }} newHref={`/kalender/neu?dokument=${d.id}`} />
      </div>
    </div>
  );
}
