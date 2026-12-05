"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState } from "react";
import { createRoom } from "./actions";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

/** Neuen Raum anlegen (nur für Admins sichtbar). */
export function RoomForm() {
  const tr = useT();
  const [state, action] = useActionState(createRoom, undefined);
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">{tr("Raum anlegen")}</h2>
      <form action={action} className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_8rem_minmax(0,3fr)_auto] sm:items-end">
        <Field label={tr("Name")}>
          <Input name="name" required maxLength={100} placeholder={tr("z. B. Besprechungsraum 1")} />
        </Field>
        <Field label={tr("Plätze")}>
          <Input name="capacity" type="number" min={1} max={10000} />
        </Field>
        <Field label={tr("Beschreibung")}>
          <Input name="description" maxLength={500} placeholder={tr("z. B. 2. OG, Beamer")} />
        </Field>
        <SubmitButton pendingText={tr("Speichern …")}>{tr("Anlegen")}</SubmitButton>
      </form>
      <div className="mt-2">
        <ErrorText>{state?.error}</ErrorText>
        {state?.message && <p className="text-sm text-success">{state.message}</p>}
      </div>
    </Card>
  );
}
