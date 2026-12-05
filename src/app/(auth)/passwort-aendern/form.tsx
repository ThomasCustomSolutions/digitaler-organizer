"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { setOwnPassword } from "../actions";

export function ForcedPasswordForm() {
  const tr = useT();
  const [state, action] = useActionState(setOwnPassword, undefined);
  return (
    <>
      <ActionForm action={action} className="flex flex-col gap-4">
        <Field label={tr("Einmal-Passwort")}>
          <Input name="currentPassword" type="password" autoComplete="current-password" required autoFocus />
        </Field>
        <Field label={tr("Neues Passwort")} hint={tr("Mindestens 8 Zeichen")}>
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label={tr("Neues Passwort wiederholen")}>
          <Input name="password2" type="password" autoComplete="new-password" required />
        </Field>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText={tr("Wird gespeichert …")}>{tr("Passwort speichern")}</SubmitButton>
      </ActionForm>
      <form action="/api/abmelden" method="post" className="mt-4 text-center">
        <button className="text-sm text-muted hover:text-text">{tr("Abbrechen und abmelden")}</button>
      </form>
    </>
  );
}
