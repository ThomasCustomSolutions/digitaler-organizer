"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Download, Folder, FolderInput, Globe, FolderPlus, Pencil, Tag, Trash2, Users, X } from "lucide-react";
import { FileIcon } from "@/components/file-icon";
import { Modal } from "@/components/modal";
import { Button, ErrorText, Field, Input, Select, buttonClass, cn } from "@/components/ui";
import type { FolderOption } from "@/components/folder-select";
import { DraggableDoc, FolderDrop } from "./folder-dnd";
import { createFolder, deleteFolder, moveDocuments, updateFolder } from "./actions";

export type DocRow = {
  id: string;
  name: string;
  mimeType: string;
  size: string;
  date: string;
  path: string | null;
  tags: string[];
  owner: string | null;
  own: boolean;
  /** liegt in der Ablage „Für alle“ */
  forAll?: boolean;
};
export type SubFolder = { id: string; name: string; total: number; href: string };

/** ZIP-Download mehrerer Dateien (Adresse für ids bzw. Ordner). */
const zipHref = (ids: string[]) => `/api/dokumente/zip?ids=${ids.join(",")}`;

/**
 * Dateiliste mit Mehrfachauswahl: markierte Dateien als ZIP herunterladen oder
 * in einen Ordner verschieben. Unterordner stehen oben und sind Ablageziele.
 */
export function DocList({
  docs,
  subfolders,
  folders,
  canMove,
  showPath,
}: {
  docs: DocRow[];
  subfolders: SubFolder[];
  folders: FolderOption[];
  canMove: boolean;
  showPath: boolean;
}) {
  const tr = useT();
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const all = docs.length > 0 && sel.size === docs.length;
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const ownSelected = docs.filter((d) => sel.has(d.id) && d.own).map((d) => d.id);

  return (
    <>
      {docs.length > 0 && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 text-sm",
            sel.size > 0 && "sticky top-14 z-10 bg-accent-soft md:top-0",
          )}
        >
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={all}
              ref={(el) => {
                if (el) el.indeterminate = sel.size > 0 && !all;
              }}
              onChange={() => setSel(all ? new Set() : new Set(docs.map((d) => d.id)))}
              className="size-4 accent-[var(--accent)]"
              aria-label={tr("Alle auswählen")}
            />
            {sel.size > 0 ? tr("{n} ausgewählt", { n: sel.size }) : tr("Alle auswählen")}
          </label>
          {sel.size > 0 && (
            <>
              <a href={zipHref([...sel])} className={buttonClass("primary", "sm")} download>
                <Download className="size-4" /> {tr("Herunterladen (ZIP)")}
              </a>
              {canMove && ownSelected.length > 0 && (
                <span className="flex items-center gap-1">
                  <Select
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    className="h-8 w-44 text-sm"
                    aria-label={tr("Verschieben nach")}
                  >
                    <option value="">{tr("Verschieben nach …")}</option>
                    <option value="__ablage__">{tr("Meine Dokumente (oberste Ebene)")}</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {"  ".repeat(f.depth)}
                        {f.depth > 0 ? "└ " : ""}
                        {f.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!target || pending}
                    onClick={() =>
                      start(async () => {
                        const res = await moveDocuments(ownSelected, target === "__ablage__" ? null : target);
                        if (res.error) return setError(res.error);
                        setError(null);
                        setSel(new Set());
                        setTarget("");
                        router.refresh();
                      })
                    }
                  >
                    <FolderInput className="size-4" /> {tr("Verschieben")}
                  </Button>
                </span>
              )}
              <button type="button" onClick={() => setSel(new Set())} className="ml-auto text-muted hover:text-text" aria-label={tr("Auswahl aufheben")}>
                <X className="size-4" />
              </button>
            </>
          )}
        </div>
      )}
      {error && (
        <div className="px-4 pt-2">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      <ul className="divide-y divide-border">
        {subfolders.map((f) => {
          const content = (
            <Link prefetch={false} href={f.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
                <Folder className="size-5" />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
              <span className="text-xs text-muted">
                {f.total === 1 ? tr("1 Datei") : tr("{n} Dateien", { n: f.total })}
              </span>
            </Link>
          );
          return <li key={f.id}>{canMove ? <FolderDrop folderId={f.id} className="rounded-none">{content}</FolderDrop> : content}</li>;
        })}
        {docs.map((d) => (
          <DraggableDoc key={d.id} id={d.id} enabled={canMove && d.own} className={cn("flex items-center", sel.has(d.id) && "bg-accent-soft/40")}>
            <label className="grid h-16 w-10 shrink-0 cursor-pointer place-items-center pl-3">
              <input
                type="checkbox"
                data-doc-select
                value={d.id}
                checked={sel.has(d.id)}
                onChange={() => toggle(d.id)}
                className="size-4 accent-[var(--accent)]"
                aria-label={tr("{name} auswählen", { name: d.name })}
              />
            </label>
            <Link prefetch={false} href={`/dokumente/${d.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 pl-2 hover:bg-surface-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                <FileIcon mimeType={d.mimeType} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.name}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <span>{d.size}</span>
                  <span>{d.date}</span>
                  {showPath && d.forAll && (
                    <span className="inline-flex items-center gap-1">
                      <Globe className="size-3 shrink-0" /> {tr("Für alle")}
                    </span>
                  )}
                  {showPath && d.path && (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Folder className="size-3 shrink-0" /> <span className="truncate">{d.path.replaceAll("/", " › ")}</span>
                    </span>
                  )}
                  {d.tags.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Tag className="size-3" /> {d.tags.join(", ")}
                    </span>
                  )}
                  {d.owner && (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" /> {d.owner}
                    </span>
                  )}
                </p>
              </div>
            </Link>
          </DraggableDoc>
        ))}
      </ul>
    </>
  );
}

/** Knöpfe für den offenen Ordner: Unterordner anlegen, umbenennen/verschieben, löschen, als ZIP laden. */
export function FolderActions({
  folder,
  folders,
  zipUrl,
  canEdit,
}: {
  /** null = oberste Ebene („Meine Dokumente“) */
  folder: { id: string; name: string; parentId: string | null } | null;
  folders: FolderOption[];
  zipUrl: string | null;
  canEdit: boolean;
}) {
  const tr = useT();
  const router = useRouter();
  const [dialog, setDialog] = useState<"neu" | "bearbeiten" | "loeschen" | null>(null);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => {
    setDialog(null);
    setError(null);
  };
  const run = (fn: () => Promise<{ error?: string; id?: string; parentId?: string | null }>, after: (r: { id?: string; parentId?: string | null }) => string | null) =>
    start(async () => {
      const r = await fn();
      if (r.error) return setError(r.error);
      close();
      const to = after(r);
      if (to) router.push(to);
      else router.refresh();
    });
  // Der Ordner selbst und seine Unterordner sind als Ziel nicht wählbar
  const own = folder ? folders.find((f) => f.id === folder.id) : null;
  const targets = own ? folders.filter((f) => f.id !== own.id && !f.path.startsWith(`${own.path}/`)) : folders;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {canEdit && (
        <button
          type="button"
          className={buttonClass("secondary", "sm")}
          onClick={() => {
            setName("");
            setDialog("neu");
          }}
        >
          <FolderPlus className="size-4" /> {folder ? tr("Unterordner") : tr("Neuer Ordner")}
        </button>
      )}
      {canEdit && folder && (
        <>
          <button
            type="button"
            className={buttonClass("ghost", "sm")}
            onClick={() => {
              setName(folder.name);
              setParent(folder.parentId ?? "");
              setDialog("bearbeiten");
            }}
            aria-label={tr("Ordner umbenennen oder verschieben")}
            title={tr("Ordner umbenennen oder verschieben")}
          >
            <Pencil className="size-4" />
          </button>
          <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setDialog("loeschen")} aria-label={tr("Ordner löschen")} title={tr("Ordner löschen")}>
            <Trash2 className="size-4" />
          </button>
        </>
      )}
      {zipUrl && (
        <a href={zipUrl} download className={buttonClass("ghost", "sm")} title={tr("Ordner mit Unterordnern als ZIP herunterladen")}>
          <Download className="size-4" /> <span className="hidden sm:inline">ZIP</span>
        </a>
      )}
      {dialog &&
        createPortal(
          <Modal label={dialog === "neu" ? tr("Neuer Ordner") : dialog === "bearbeiten" ? tr("Ordner bearbeiten") : tr("Ordner löschen")} onClose={close} className="max-w-md">
            {dialog === "loeschen" ? (
              <>
                <h2 className="mb-2 text-lg font-semibold">{tr("Ordner „{name}“ löschen?", { name: folder!.name })}</h2>
                <p className="text-sm text-muted">{tr("Dateien und Unterordner bleiben erhalten und rutschen eine Ebene nach oben.")}</p>
                <ErrorText>{error ?? undefined}</ErrorText>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="danger"
                    disabled={pending}
                    onClick={() => run(() => deleteFolder(folder!.id), (r) => `/dokumente?ordner=${r.parentId ?? "ablage"}`)}
                  >
                    <Trash2 className="size-4" /> {tr("Löschen")}
                  </Button>
                  <Button variant="ghost" onClick={close}>
                    {tr("Abbrechen")}
                  </Button>
                </div>
              </>
            ) : (
              <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (dialog === "neu") run(() => createFolder(folder?.id ?? null, name), (r) => `/dokumente?ordner=${r.id}`);
                  else run(() => updateFolder(folder!.id, name, parent || null), () => null);
                }}
              >
                <h2 className="text-lg font-semibold">
                  {dialog === "neu" ? (folder ? tr("Unterordner in „{name}“", { name: folder.name }) : tr("Neuer Ordner")) : tr("Ordner bearbeiten")}
                </h2>
                <Field label={tr("Name")}>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoFocus />
                </Field>
                {dialog === "bearbeiten" && (
                  <Field label={tr("Liegt in")}>
                    <Select value={parent} onChange={(e) => setParent(e.target.value)}>
                      <option value="">{tr("Meine Dokumente (oberste Ebene)")}</option>
                      {targets.map((f) => (
                        <option key={f.id} value={f.id}>
                          {"  ".repeat(f.depth)}
                          {f.depth > 0 ? "└ " : ""}
                          {f.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <ErrorText>{error ?? undefined}</ErrorText>
                <div className="flex gap-2">
                  <Button type="submit" disabled={pending}>
                    {tr("Speichern")}
                  </Button>
                  <Button type="button" variant="ghost" onClick={close}>
                    {tr("Abbrechen")}
                  </Button>
                </div>
              </form>
            )}
          </Modal>,
          document.body,
        )}
    </div>
  );
}
