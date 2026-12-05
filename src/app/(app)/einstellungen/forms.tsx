"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { changePassword, updateProfile } from "./actions";
import { ErrorText, Field, Input } from "@/components/ui";
import { PersonFields, type PersonValues } from "@/components/person-fields";
import type { PrivateCapable } from "@/lib/person";
import type { FormState } from "@/app/(auth)/actions";
import { SubmitButton } from "@/components/submit-button";

/** Profil eines Kontos: dieselben Felder wie ein Kontakt, je Feld „privat“ wählbar. Auch für Admins (fremdes Konto). */
export function ProfileForm({
  values,
  privateFields,
  needsReview,
  action = updateProfile,
}: {
  values: PersonValues;
  privateFields: PrivateCapable[];
  needsReview?: boolean;
  action?: (state: FormState, data: FormData) => Promise<FormState>;
}) {
  const tr = useT();
  const [state, formAction] = useActionState(action, undefined);
  return (
    <ActionForm action={formAction} className="grid gap-4 sm:grid-cols-2">
      {needsReview && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm sm:col-span-2">
          {tr("Der Name wurde bei der Umstellung auf Vor- und Nachname nicht eindeutig erkannt. Bitte prüfen und speichern.")}
        </p>
      )}
      <PersonFields v={values} privacy={privateFields} emailReadOnly />
      <p className="text-xs text-muted sm:col-span-2">
        {tr("Alle Angaben sind optional außer dem Vornamen. Mit „privat“ markierte Felder sehen nur du und Admins, den Rest sieht das Team unter Kontakte.")}
      </p>
      <div className="sm:col-span-2">
        <ErrorText>{state?.error}</ErrorText>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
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
