"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useRef, useState, useTransition } from "react";
import { FolderSelect, type FolderOption } from "@/components/folder-select";
import { createPortal } from "react-dom";
import { FileUp } from "lucide-react";
import { Modal } from "@/components/modal";
import { Button, ErrorText, cn } from "@/components/ui";
import type { LinkOption } from "@/components/link-picker";
import { myFolders, uploadAttachment } from "@/app/(app)/dokumente/actions";
import { ACCEPT, ALLOWED_HINT, MAX_UPLOAD_MB, checkFiles } from "@/lib/file-types";

/**
 * Popup „Datei hochladen“ für Termin und Aufgabe: lädt sofort in „Dokumente“ hoch
 * und hängt die Datei an. Ziehen und Ablegen oder Auswahl. Per Portal an <body>,
 * damit das Dateifeld nicht im umgebenden Formular landet.
 */
export function AttachmentUploadDialog({ onCreated, onClose }: { query: string; onCreated: (o: LinkOption) => void; onClose: () => void }) {
  const tr = useT();
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const [folders, setFolders] = useState<FolderOption[] | null>(null);
  // Ordnerbaum erst beim Öffnen laden; zuletzt gewählter Ordner ist vorausgewählt
  useEffect(() => {
    myFolders().then(setFolders, () => setFolders([]));
  }, []);
  const last = typeof window !== "undefined" ? (localStorage.getItem("anhang-ordner") ?? "") : "";

  function upload(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const err = checkFiles(files, tr);
    if (err) return setError(err);
    setError(null);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    // Ordner (und ggf. neuer Unterordner) aus dem Popup
    form.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name=folderId], [name=newFolder]").forEach((el) => {
      fd.set(el.name, el.value);
      if (el.name === "folderId") localStorage.setItem("anhang-ordner", el.value);
    });
    start(async () => {
      const res = await uploadAttachment(fd);
      if ("error" in res) return setError(res.error);
      res.options.forEach(onCreated);
      onClose();
    });
  }

  return createPortal(
    <Modal label={tr("Datei hochladen und anhängen")} onClose={onClose} className="max-w-lg">
      <h2 className="mb-4 text-lg font-semibold">{tr("Datei hochladen und anhängen")}</h2>
      <div ref={form} className="mb-3 flex flex-col gap-1.5">
        <span className="text-sm font-medium">{tr("Ablegen in Ordner")}</span>
        {folders ? (
          <FolderSelect folders={folders} defaultValue={folders.some((f) => f.id === last) ? last : ""} />
        ) : (
          <div className="h-10 animate-pulse rounded-lg bg-surface-2" />
        )}
      </div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-8 text-center",
          over ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface-2 hover:border-accent",
          pending && "pointer-events-none opacity-60",
        )}
      >
        <FileUp className="size-7 text-muted" />
        <span className="font-medium">
          {pending ? tr("Wird hochgeladen …") : <>{tr("Datei hierher ziehen oder")}{" "}<span className="text-accent underline">{tr("auswählen")}</span></>}
        </span>
        <span className="text-xs text-muted">
          {tr(ALLOWED_HINT)} {tr("· bis")}{" "}{MAX_UPLOAD_MB} MB
        </span>
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => upload(e.target.files)} />
      </label>
      <p className="mt-2 text-xs text-muted">{tr("Die Datei liegt danach auch unter Dokumente im gewählten Ordner.")}</p>
      <ErrorText>{error ?? undefined}</ErrorText>
      <div className="mt-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr("Abbrechen")}</Button>
      </div>
    </Modal>,
    document.body,
  );
}
