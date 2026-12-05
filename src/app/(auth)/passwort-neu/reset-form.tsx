"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { resetPassword } from "../actions";

export function ResetForm({ token }: { token: string }) {
  const tr = useT();
  const [state, action] = useActionState(resetPassword, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">{tr("Neues Passwort")}</h1>
      <p className="mb-5 text-sm text-muted">{tr("Lege ein neues Passwort fest. Danach meldest du dich damit an.")}</p>
      <ActionForm action={action} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        <Field label={tr("Neues Passwort")} hint={tr("Mindestens 8 Zeichen")}>
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus />
        </Field>
        <Field label={tr("Passwort wiederholen")}>
          <Input name="password2" type="password" autoComplete="new-password" required />
        </Field>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText={tr("Speichern …")}>{tr("Passwort speichern")}</SubmitButton>
      </ActionForm>
    </Card>
  );
}
