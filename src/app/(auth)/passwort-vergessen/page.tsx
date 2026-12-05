"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requestReset } from "../actions";

export default function ForgotPasswordPage() {
  const tr = useT();
  const [state, action] = useActionState(requestReset, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">{tr("Passwort vergessen")}</h1>
      <p className="mb-5 text-sm text-muted">
        {tr("Gib deine E-Mail-Adresse oder deinen Benutzernamen ein. Mit E-Mail bekommst du einen Link für ein neues Passwort. Ohne E-Mail geht die Anfrage an die Administratoren, die dir ein Einmal-Passwort geben.")}</p>
      {state?.message ? (
        <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success" role="status">
          {state.message}
        </p>
      ) : (
        <ActionForm action={action} className="flex flex-col gap-4">
          <Field label={tr("E-Mail oder Benutzername")}>
            <Input name="login" autoComplete="username" autoCapitalize="none" required autoFocus maxLength={200} />
          </Field>
          <ErrorText>{state?.error}</ErrorText>
          <SubmitButton pendingText={tr("Wird gesendet …")}>{tr("Anfrage senden")}</SubmitButton>
        </ActionForm>
      )}
      <p className="mt-5 text-sm">
        <Link href="/login" className="text-accent hover:underline">
          {tr("Zurück zur Anmeldung")}</Link>
      </p>
    </Card>
  );
}
