"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { login } from "../actions";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm() {
  const [state, action] = useActionState(login, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">Anmelden</h1>
      <p className="mb-5 text-sm text-muted">Melde dich mit deinem Konto an.</p>
      <ActionForm action={action} className="flex flex-col gap-4">
        <Field label="E-Mail">
          <Input name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Passwort">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText="Anmelden …">Anmelden</SubmitButton>
      </ActionForm>
      <p className="mt-5 text-xs text-muted">
        Noch kein Konto? Neue Konten legt ein Administrator an.
      </p>
    </Card>
  );
}
