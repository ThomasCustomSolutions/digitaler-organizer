"use client";

import { useT } from "@/components/i18n-provider";
import { useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { FileUp } from "lucide-react";
import { Modal } from "@/components/modal";
import { Button, ErrorText, cn } from "@/components/ui";
import type { LinkOption } from "@/components/link-picker";
import { uploadAttachment } from "@/app/(app)/dokumente/actions";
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

  function upload(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const err = checkFiles(files, tr);
    if (err) return setError(err);
    setError(null);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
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
      <p className="mt-2 text-xs text-muted">{tr("Die Datei landet auch unter Dokumente (ohne Ordner).")}</p>
      <ErrorText>{error ?? undefined}</ErrorText>
      <div className="mt-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr("Abbrechen")}</Button>
      </div>
    </Modal>,
    document.body,
  );
}
