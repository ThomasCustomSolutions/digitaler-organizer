"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState, useState } from "react";
import { Upload, X } from "lucide-react";
import { uploadDocuments } from "./actions";
import { Button, Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function UploadForm({ folders, currentFolder }: { folders: string[]; currentFolder: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(uploadDocuments, undefined);

  if (!open)
    return (
      <Button onClick={() => setOpen(true)}>
        <Upload className="size-4" /> Hochladen
      </Button>
    );

  return (
    <Card className="w-full p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Dateien hochladen</h2>
        <button onClick={() => setOpen(false)} aria-label="Schließen" className="text-muted">
          <X className="size-5" />
        </button>
      </div>
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
        <Field label="Dateien" hint="Bis 20 MB pro Datei, mehrere gleichzeitig möglich" className="sm:col-span-2">
          <input
            name="files"
            type="file"
            multiple
            required
            className="block w-full rounded-lg border border-dashed border-border bg-surface-2 p-4 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-accent-text"
          />
        </Field>
        <Field label="Ordner" hint="z. B. Steuern/2026, leer = oberste Ebene">
          <Input name="folder" list="folder-list" defaultValue={currentFolder} />
          <datalist id="folder-list">
            {folders.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </Field>
        <Field label="Schlagwörter" hint="Mit Komma trennen, z. B. rechnung, auto">
          <Input name="tags" />
        </Field>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="sm:col-span-2">
          <SubmitButton pendingText="Wird hochgeladen …">
            <Upload className="size-4" /> Hochladen
          </SubmitButton>
        </div>
      </ActionForm>
    </Card>
  );
}
