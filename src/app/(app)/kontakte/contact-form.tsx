"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState } from "react";
import { buttonClass, Card, ErrorText, Field, Input, Textarea } from "@/components/ui";
import { DateInput } from "@/components/date-time";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/app/(auth)/actions";

export type ContactValues = {
  firstName: string;
  lastName: string;
  company: string;
  email: string;
  phone: string;
  mobile: string;
  street: string;
  postalCode: string;
  city: string;
  birthday: string;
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
        <Field label={tr("Vorname")}>
          <Input name="firstName" defaultValue={v?.firstName} required autoFocus={!v} autoComplete="off" />
        </Field>
        <Field label={tr("Nachname")}>
          <Input name="lastName" defaultValue={v?.lastName} autoComplete="off" />
        </Field>
        <Field label={tr("Firma")} className="sm:col-span-2">
          <Input name="company" defaultValue={v?.company} />
        </Field>
        <Field label={tr("E-Mail")}>
          <Input name="email" type="email" defaultValue={v?.email} />
        </Field>
        <Field label={tr("Telefon")}>
          <Input name="phone" type="tel" defaultValue={v?.phone} />
        </Field>
        <Field label={tr("Mobil")}>
          <Input name="mobile" type="tel" defaultValue={v?.mobile} />
        </Field>
        <Field label={tr("Geburtstag")}>
          <DateInput name="birthday" defaultValue={v?.birthday} />
        </Field>
        <Field label={tr("Straße")} className="sm:col-span-2">
          <Input name="street" defaultValue={v?.street} />
        </Field>
        <Field label="PLZ">
          <Input name="postalCode" defaultValue={v?.postalCode} inputMode="numeric" />
        </Field>
        <Field label={tr("Ort")}>
          <Input name="city" defaultValue={v?.city} />
        </Field>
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
