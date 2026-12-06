"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState, useEffect, useRef, useState } from "react";
import { FileUp, Upload, X } from "lucide-react";
import { uploadDocuments } from "./actions";
import { Card, ErrorText, Field, Input, cn } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { FolderSelect, type FolderOption } from "@/components/folder-select";
import { ACCEPT, ALLOWED_HINT, MAX_UPLOAD_MB, checkFiles } from "@/lib/file-types";

/**
 * Hochladen per Ziehen und Ablegen oder Dateiauswahl. Nach der Auswahl erscheinen
 * Ordner und Schlagwörter. In den Vorlagen gibt es keinen Ordner.
 */
export function UploadForm({ folders, currentFolder, template = false }: { folders: FolderOption[]; currentFolder: string; template?: boolean }) {
  const tr = useT();
  const [state, action] = useActionState(uploadDocuments, undefined);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const localError = files.length ? checkFiles(files, tr) : null;
  // Knopf „Neues Dokument“ im Seitenkopf öffnet die Dateiauswahl
  useEffect(() => {
    const pick = () => input.current?.click();
    window.addEventListener("neues-dokument", pick);
    return () => window.removeEventListener("neues-dokument", pick);
  }, []);

  function take(list: FileList | File[]) {
    const merged = [...files];
    for (const f of list) if (!merged.some((m) => m.name === f.name && m.size === f.size)) merged.push(f);
    setFiles(merged);
    sync(merged);
  }
  function sync(list: File[]) {
    if (!input.current) return;
    const dt = new DataTransfer();
    list.forEach((f) => dt.items.add(f));
    input.current.files = dt.files;
  }
  function remove(i: number) {
    const next = files.filter((_, j) => j !== i);
    setFiles(next);
    sync(next);
  }

  return (
    <Card className="w-full p-4">
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
        {template && <input type="hidden" name="vorlage" value="1" />}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            if (e.dataTransfer.files.length) take(e.dataTransfer.files);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors sm:col-span-2",
            over ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface-2 hover:border-accent",
          )}
        >
          <FileUp className="size-7 text-muted" />
          <span className="font-medium">
            {template ? tr("Vorlagen hierher ziehen") : tr("Dateien hierher ziehen")} {tr("oder")} <span className="text-accent underline">{tr("auswählen")}</span>
          </span>
          <span className="text-xs text-muted">
            {tr(ALLOWED_HINT)} {tr("· bis")}{" "}{MAX_UPLOAD_MB} {tr("MB pro Datei")}</span>
          <input
            ref={input}
            name="files"
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => e.target.files && take(e.target.files)}
          />
        </label>

        {files.length > 0 && (
          <>
            <ul className="flex flex-col gap-1 sm:col-span-2">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-muted">{tr.bytes(f.size)}</span>
                  <button type="button" onClick={() => remove(i)} aria-label={tr("{name} entfernen", { name: f.name })} className="text-muted hover:text-danger">
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            {!template && (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{tr("Ordner")}</span>
                <FolderSelect folders={folders} defaultValue={currentFolder} />
              </div>
            )}
            <Field label={tr("Schlagwörter")} hint={tr("Mit Komma trennen, z. B. rechnung, auto")} className={template ? "sm:col-span-2" : undefined}>
              <Input name="tags" />
            </Field>
            <div className="sm:col-span-2">
              <ErrorText>{localError ?? state?.error}</ErrorText>
            </div>
            <div className={cn("flex gap-2 sm:col-span-2", localError && "hidden")}>
              <SubmitButton pendingText={tr("Wird hochgeladen …")}>
                <Upload className="size-4" /> {files.length === 1 ? tr("Datei hochladen") : tr("{length} Dateien hochladen", { length: files.length })}
              </SubmitButton>
            </div>
          </>
        )}
        {files.length === 0 && state?.error && (
          <div className="sm:col-span-2">
            <ErrorText>{state.error}</ErrorText>
          </div>
        )}
      </ActionForm>
    </Card>
  );
}
