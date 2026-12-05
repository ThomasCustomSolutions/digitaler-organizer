"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { setupFirstAdmin } from "../actions";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function SetupForm() {
  const tr = useT();
  const [state, action] = useActionState(setupFirstAdmin, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">{tr("Ersteinrichtung")}</h1>
      <p className="mb-5 text-sm text-muted">
        {tr("Lege das erste Konto an. Es bekommt Administrator-Rechte und kann weitere Nutzer anlegen.")}</p>
      <ActionForm action={action} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr("Vorname")}>
            <Input name="firstName" autoComplete="given-name" required autoFocus maxLength={100} />
          </Field>
          <Field label={tr("Nachname")}>
            <Input name="lastName" autoComplete="family-name" maxLength={100} />
          </Field>
        </div>
        <Field label={tr("E-Mail")}>
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label={tr("Passwort")} hint={tr("Mindestens 8 Zeichen")}>
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label={tr("Passwort wiederholen")}>
          <Input name="password2" type="password" autoComplete="new-password" required />
        </Field>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText={tr("Wird angelegt …")}>{tr("Konto anlegen")}</SubmitButton>
      </ActionForm>
    </Card>
  );
}
