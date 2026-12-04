"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { setupFirstAdmin } from "../actions";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function SetupForm() {
  const [state, action] = useActionState(setupFirstAdmin, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">Ersteinrichtung</h1>
      <p className="mb-5 text-sm text-muted">
        Lege das erste Konto an. Es bekommt Administrator-Rechte und kann weitere Nutzer anlegen.
      </p>
      <ActionForm action={action} className="flex flex-col gap-4">
        <Field label="Name">
          <Input name="name" autoComplete="name" required autoFocus />
        </Field>
        <Field label="E-Mail">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Passwort" hint="Mindestens 8 Zeichen">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label="Passwort wiederholen">
          <Input name="password2" type="password" autoComplete="new-password" required />
        </Field>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText="Wird angelegt …">Konto anlegen</SubmitButton>
      </ActionForm>
    </Card>
  );
}
