"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState } from "react";
import { buttonClass, Card, ErrorText, Field, Textarea } from "@/components/ui";
import { PersonFields, type PersonValues } from "@/components/person-fields";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/app/(auth)/actions";

export type ContactValues = PersonValues & {
  notes: string;
  favorite: boolean;
};

export function ContactForm({
  action,
  values,
  cancelHref,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  values?: ContactValues;
  cancelHref: string;
}) {
  const tr = useT();
  const [state, formAction] = useActionState(action, undefined);
  const v = values;
  return (
    <Card className="p-5">
      <ActionForm action={formAction} className="grid gap-4 sm:grid-cols-2">
        <PersonFields v={v} autoFocus={!v} />
        <Field label={tr("Notizen")} className="sm:col-span-2">
          <Textarea name="notes" defaultValue={v?.notes} />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="favorite" defaultChecked={v?.favorite} className="size-4 accent-[var(--accent)]" />
          {tr("Als Favorit markieren")}</label>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton pendingText={tr("Speichern …")}>{tr("Speichern")}</SubmitButton>
          <Link href={cancelHref} className={buttonClass("ghost")}>
            {tr("Abbrechen")}</Link>
        </div>
      </ActionForm>
    </Card>
  );
}
