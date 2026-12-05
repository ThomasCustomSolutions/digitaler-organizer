"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { Globe } from "lucide-react";
import { useActionState } from "react";
import { login } from "../actions";
import { Card, ErrorText, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm({ resetDone = false }: { resetDone?: boolean }) {
  const tr = useT();
  const [state, action] = useActionState(login, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">{tr("Anmelden")}</h1>
      <p className="mb-5 text-sm text-muted">{tr("Melde dich mit deinem Konto an.")}</p>
      {resetDone && (
        <p className="mb-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success" role="status">
          {tr("Passwort geändert. Du kannst dich jetzt anmelden.")}</p>
      )}
      <ActionForm action={action} className="flex flex-col gap-4">
        <Field label={tr("E-Mail oder Benutzername")}>
          <Input
            name="login"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoFocus
          />
        </Field>
        <Field label={tr("Passwort")}>
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <Link href="/passwort-vergessen" className="-mt-2 self-end text-sm text-accent hover:underline">
          {tr("Passwort vergessen?")}</Link>
        <ErrorText>{state?.error}</ErrorText>
        <SubmitButton pendingText={tr("Anmelden …")}>{tr("Anmelden")}</SubmitButton>
      </ActionForm>
      <p className="mt-5 text-xs text-muted">{tr("Noch kein Konto? Neue Konten legt ein Administrator an.")}</p>
      <Link
        href="/oeffentlich"
        className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium hover:bg-surface-2"
      >
        <Globe className="size-4" /> {tr("Öffentliche Termine ohne Anmeldung ansehen")}</Link>
    </Card>
  );
}
