"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { updateDocument } from "../actions";
import { ErrorText, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function DocumentForm({
  id,
  values,
  folders,
}: {
  id: string;
  values: { name: string; description: string; folder: string; tags: string };
  folders: string[];
}) {
  const [state, action] = useActionState(updateDocument.bind(null, id), undefined);
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Name" className="sm:col-span-2">
        <Input name="name" defaultValue={values.name} required maxLength={255} />
      </Field>
      <Field label="Ordner">
        <Input name="folder" list="folders" defaultValue={values.folder} />
        <datalist id="folders">
          {folders.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </Field>
      <Field label="Schlagwörter" hint="Mit Komma trennen">
        <Input name="tags" defaultValue={values.tags} />
      </Field>
      <Field label="Beschreibung" className="sm:col-span-2">
        <Textarea name="description" defaultValue={values.description} maxLength={2000} />
      </Field>
      <div className="sm:col-span-2">
        <ErrorText>{state?.error}</ErrorText>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton pendingText="Speichern …">Speichern</SubmitButton>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}
