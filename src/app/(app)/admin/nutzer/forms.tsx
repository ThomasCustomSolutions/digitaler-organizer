"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, RefreshCw, UserPlus, X } from "lucide-react";
import { createUser, resetPassword, setRole } from "./actions";
import { Button, Card, ErrorText, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function CreateUserForm() {
  const [open, setOpen] = useState(false);
  // Nach erfolgreichem Anlegen das Formular leeren, bei Fehlern die Eingaben behalten
  const [created, setCreated] = useState(0);
  const [state, action] = useActionState(async (prev: Awaited<ReturnType<typeof createUser>>, data: FormData) => {
    const result = await createUser(prev, data);
    if (result?.message) setCreated((n) => n + 1);
    return result;
  }, undefined);
  if (!open)
    return (
      <Button onClick={() => setOpen(true)}>
        <UserPlus className="size-4" /> Nutzer anlegen
      </Button>
    );
  return (
    <Card className="w-full p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Neuen Nutzer anlegen</h2>
        <button onClick={() => setOpen(false)} aria-label="Schließen" className="text-muted">
          <X className="size-5" />
        </button>
      </div>
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2" key={created}>
        <Field label="Name">
          <Input name="name" required autoComplete="off" />
        </Field>
        <Field
          label="Benutzername"
          hint="Zum Anmelden ohne E-Mail, z. B. test1. Optional, wenn eine E-Mail angegeben ist."
        >
          <Input name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={30} />
        </Field>
        <Field label="E-Mail" hint="Optional. Nötig für „Passwort vergessen“ per Mail.">
          <Input name="email" type="email" autoComplete="off" />
        </Field>
        <Field label="Startpasswort" hint="Mindestens 8 Zeichen. Der Nutzer kann es später ändern.">
          <Input name="password" type="text" minLength={8} required autoComplete="new-password" />
        </Field>
        <Field label="Rolle">
          <Select name="role" defaultValue="user">
            <option value="user">Nutzer</option>
            <option value="admin">Administrator</option>
            <option value="guest">Gast (sieht nur öffentliche Termine)</option>
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
          {state?.message && <p className="text-sm text-success">{state.message}</p>}
        </div>
        <div className="sm:col-span-2">
          <SubmitButton pendingText="Wird angelegt …">Anlegen</SubmitButton>
        </div>
      </ActionForm>
    </Card>
  );
}

/** Gut lesbares Zufallspasswort ohne verwechselbare Zeichen (l, 1, O, 0) */
function generatePassword() {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function ResetPasswordForm({ userId, requested = false }: { userId: string; requested?: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const router = useRouter();
  const [state, action] = useActionState(resetPassword.bind(null, userId), undefined);
  if (!open)
    return (
      <Button
        variant={requested ? "secondary" : "ghost"}
        size="sm"
        onClick={() => {
          setPassword(generatePassword());
          setOpen(true);
        }}
        aria-label="Passwort setzen"
        title="Passwort setzen"
      >
        <KeyRound className="size-4" />
        {requested && "Einmal-Passwort"}
      </Button>
    );
  return (
    <ActionForm action={action} className="flex w-full flex-wrap items-center gap-2">
      <Input
        name="password"
        type="text"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-label="Neues Passwort"
        minLength={8}
        required
        autoComplete="off"
        className="h-8 max-w-48 font-mono"
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setPassword(generatePassword())}
        title="Neu erzeugen"
      >
        <RefreshCw className="size-4" />
      </Button>
      <label className="flex items-center gap-1.5 text-xs">
        <input type="checkbox" name="once" defaultChecked /> Einmal-Passwort (beim Login ändern)
      </label>
      <SubmitButton size="sm">Setzen</SubmitButton>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setOpen(false);
          if (state?.message) router.refresh();
        }}
      >
        Schließen
      </Button>
      {state?.error && <span className="text-xs text-danger">{state.error}</span>}
      {state?.message && <span className="text-xs text-success">{state.message}</span>}
    </ActionForm>
  );
}

/** Rollenauswahl, speichert direkt beim Ändern. */
export function RoleSelect({ userId, role }: { userId: string; role: string }) {
  return (
    <form action={setRole.bind(null, userId)}>
      <Select
        name="role"
        defaultValue={role}
        aria-label="Rolle"
        className="h-8 w-36 text-xs!"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        <option value="user">Nutzer</option>
        <option value="admin">Administrator</option>
        <option value="guest">Gast</option>
      </Select>
    </form>
  );
}
