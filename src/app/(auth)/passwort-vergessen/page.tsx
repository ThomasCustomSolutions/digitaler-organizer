"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requestReset } from "../actions";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestReset, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">Passwort vergessen</h1>
      <p className="mb-5 text-sm text-muted">
        Gib deine E-Mail-Adresse ein. Du bekommst einen Link, mit dem du ein neues Passwort festlegst.
      </p>
      {state?.message ? (
        <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success" role="status">
          {state.message}
        </p>
      ) : (
        <ActionForm action={action} className="flex flex-col gap-4">
          <Field label="E-Mail">
            <Input name="email" type="email" autoComplete="email" required autoFocus />
          </Field>
          <ErrorText>{state?.error}</ErrorText>
          <SubmitButton pendingText="Wird gesendet …">Link anfordern</SubmitButton>
        </ActionForm>
      )}
      <p className="mt-5 text-sm">
        <Link href="/login" className="text-accent hover:underline">
          Zurück zur Anmeldung
        </Link>
      </p>
    </Card>
  );
}
