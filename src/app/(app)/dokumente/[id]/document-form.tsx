"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { updateDocument } from "../actions";
import { ErrorText, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import type { FolderOption } from "@/components/folder-select";
import { PlaceSelect } from "../place-select";

export function DocumentForm({
  id,
  values,
  folders,
  template = false,
}: {
  template?: boolean;
  id: string;
  values: { name: string; description: string; folderId: string | null; tags: string; forAll: boolean };
  /** null = Ordner nicht änderbar (fremde Datei) */
  folders: FolderOption[] | null;
}) {
  const tr = useT();
  const [state, action] = useActionState(updateDocument.bind(null, id), undefined);
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label={tr("Name")} className="sm:col-span-2">
        <Input name="name" defaultValue={values.name} required maxLength={255} />
      </Field>
      {!template && folders && <PlaceSelect folders={folders} defaultFolder={values.folderId} defaultForAll={values.forAll} />}
      <Field label={tr("Schlagwörter")} hint={tr("Mit Komma trennen")} className="sm:col-span-2">
        <Input name="tags" defaultValue={values.tags} />
      </Field>
      <Field label={tr("Beschreibung")} className="sm:col-span-2">
        <Textarea name="description" defaultValue={values.description} maxLength={2000} />
      </Field>
      <div className="sm:col-span-2">
        <ErrorText>{state?.error}</ErrorText>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton pendingText={tr("Speichern …")}>{tr("Speichern")}</SubmitButton>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}
