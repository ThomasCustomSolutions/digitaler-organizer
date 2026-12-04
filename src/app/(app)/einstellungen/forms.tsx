"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { changePassword, updateName } from "./actions";
import { ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState(updateName, undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Field label="Name">
        <Input name="name" defaultValue={name} required maxLength={100} />
      </Field>
      <ErrorText>{state?.error}</ErrorText>
      <div className="flex items-center gap-3">
        <SubmitButton>Speichern</SubmitButton>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-4" key={state?.message}>
      <Field label="Aktuelles Passwort">
        <Input name="currentPassword" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="Neues Passwort" hint="Mindestens 8 Zeichen">
        <Input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Neues Passwort wiederholen">
        <Input name="newPassword2" type="password" autoComplete="new-password" required />
      </Field>
      <ErrorText>{state?.error}</ErrorText>
      {state?.message && <p className="text-sm text-success">{state.message}</p>}
      <div>
        <SubmitButton>Passwort ändern</SubmitButton>
      </div>
    </ActionForm>
  );
}
