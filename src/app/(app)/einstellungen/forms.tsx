"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { changePassword, updateProfile } from "./actions";
import { ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export type ProfileValues = { name: string; position: string; phone: string; mobile: string };

export function ProfileForm({ values }: { values: ProfileValues }) {
  const tr = useT();
  const [state, action] = useActionState(updateProfile, undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Field label={tr("Name")}>
        <Input name="name" defaultValue={values.name} required maxLength={100} />
      </Field>
      <Field label={tr("Funktion oder Abteilung")} hint={tr("Optional. Erscheint mit Telefon und Mobil im Team unter Kontakte.")}>
        <Input name="position" defaultValue={values.position} maxLength={100} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("Telefon")}>
          <Input name="phone" type="tel" defaultValue={values.phone} maxLength={50} />
        </Field>
        <Field label={tr("Mobil")}>
          <Input name="mobile" type="tel" defaultValue={values.mobile} maxLength={50} />
        </Field>
      </div>
      <ErrorText>{state?.error}</ErrorText>
      <div className="flex items-center gap-3">
        <SubmitButton>{tr("Speichern")}</SubmitButton>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}

export function PasswordForm() {
  const tr = useT();
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-4" key={state?.message}>
      <Field label={tr("Aktuelles Passwort")}>
        <Input name="currentPassword" type="password" autoComplete="current-password" required />
      </Field>
      <Field label={tr("Neues Passwort")} hint={tr("Mindestens 8 Zeichen")}>
        <Input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label={tr("Neues Passwort wiederholen")}>
        <Input name="newPassword2" type="password" autoComplete="new-password" required />
      </Field>
      <ErrorText>{state?.error}</ErrorText>
      {state?.message && <p className="text-sm text-success">{state.message}</p>}
      <div>
        <SubmitButton>{tr("Passwort ändern")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
