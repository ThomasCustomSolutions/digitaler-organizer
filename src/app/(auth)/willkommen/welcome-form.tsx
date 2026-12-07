"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { acceptLoginLink } from "../actions";

export function WelcomeForm({ token, firstName, loginName }: { token: string; firstName: string; loginName: string }) {
  const tr = useT();
  const [state, action] = useActionState(acceptLoginLink, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">{tr("Willkommen, {name}!", { name: firstName })}</h1>
      <p className="mb-4 text-sm text-muted">
        {tr("Lege jetzt dein eigenes Passwort fest. Danach bist du direkt angemeldet. Der Link funktioniert nur einmal.")}
      </p>
      <p className="mb-5 rounded-lg bg-surface-2 px-3 py-2 text-sm">
        {tr("Dein Anmeldename")}: <span className="font-mono font-medium">{loginName}</span>
      </p>
      <ActionForm action={action} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        {/* Für Passwort-Manager: zum neuen Passwort gehört dieser Anmeldename */}
        <input type="text" name="username" value={loginName} autoComplete="username" readOnly hidden />
        <Field label={tr("Neues Passwort")} hint={tr("Mindestens 8 Zeichen")}>
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus />
        </Field>
        <Field label={tr("Passwort wiederholen")}>
          <Input name="password2" type="password" autoComplete="new-password" required />
        </Field>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText={tr("Speichern …")}>{tr("Passwort speichern und loslegen")}</SubmitButton>
      </ActionForm>
    </Card>
  );
}
