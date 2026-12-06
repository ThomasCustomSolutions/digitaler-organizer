"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, RefreshCw, X } from "lucide-react";
import { createUser, resetPassword, setRole } from "./actions";
import { Button, Card, ErrorText, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function CreateUserForm() {
  const tr = useT();
  const [open, setOpen] = useState(false);
  // Nach erfolgreichem Anlegen das Formular leeren, bei Fehlern die Eingaben behalten
  const [created, setCreated] = useState(0);
  const [state, action] = useActionState(async (prev: Awaited<ReturnType<typeof createUser>>, data: FormData) => {
    const result = await createUser(prev, data);
    if (result?.message) setCreated((n) => n + 1);
    return result;
  }, undefined);
  // Der Knopf „Neuer Nutzer“ im Seitenkopf öffnet das Formular
  useEffect(() => {
    const show = () => {
      setOpen(true);
      requestAnimationFrame(() => {
        const el = document.getElementById("neuer-nutzer");
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
        el?.querySelector<HTMLInputElement>("input[name=firstName]")?.focus({ preventScroll: true });
      });
    };
    window.addEventListener("neuer-nutzer", show);
    return () => window.removeEventListener("neuer-nutzer", show);
  }, []);
  if (!open) return null;
  return (
    <Card className="mb-5 w-full p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">{tr("Neuen Nutzer anlegen")}</h2>
        <button onClick={() => setOpen(false)} aria-label={tr("Schließen")} className="text-muted">
          <X className="size-5" />
        </button>
      </div>
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2" key={created}>
        <Field label={tr("Vorname")}>
          <Input name="firstName" required autoComplete="off" maxLength={100} />
        </Field>
        <Field label={tr("Nachname")}>
          <Input name="lastName" autoComplete="off" maxLength={100} />
        </Field>
        <Field
          label={tr("Benutzername")}
          hint={tr("Zum Anmelden ohne E-Mail, z. B. test1. Optional, wenn eine E-Mail angegeben ist.")}
        >
          <Input name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={30} />
        </Field>
        <Field label={tr("E-Mail")} hint={tr("Optional. Nötig für „Passwort vergessen“ per Mail.")}>
          <Input name="email" type="email" autoComplete="off" />
        </Field>
        <Field label={tr("Startpasswort")} hint={tr("Mindestens 8 Zeichen. Der Nutzer kann es später ändern.")}>
          <Input name="password" type="text" minLength={8} required autoComplete="new-password" />
        </Field>
        <Field label={tr("Rolle")}>
          <Select name="role" defaultValue="user">
            <option value="user">{tr("Nutzer")}</option>
            <option value="admin">{tr("Administrator")}</option>
            <option value="guest">{tr("Gast (sieht nur öffentliche Termine)")}</option>
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
          {state?.message && <p className="text-sm text-success">{state.message}</p>}
        </div>
        <div className="sm:col-span-2">
          <SubmitButton pendingText={tr("Wird angelegt …")}>{tr("Anlegen")}</SubmitButton>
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
  const tr = useT();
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
        aria-label={tr("Passwort setzen")}
        title={tr("Passwort setzen")}
      >
        <KeyRound className="size-4" />
        {requested && tr("Einmal-Passwort")}
      </Button>
    );
  return (
    <ActionForm action={action} className="flex w-full flex-wrap items-center gap-2">
      <Input
        name="password"
        type="text"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-label={tr("Neues Passwort")}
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
        title={tr("Neu erzeugen")}
      >
        <RefreshCw className="size-4" />
      </Button>
      <label className="flex items-center gap-1.5 text-xs">
        <input type="checkbox" name="once" defaultChecked /> {tr("Einmal-Passwort (beim Login ändern)")}</label>
      <SubmitButton size="sm">{tr("Setzen")}</SubmitButton>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setOpen(false);
          if (state?.message) router.refresh();
        }}
      >
        {tr("Schließen")}</Button>
      {state?.error && <span className="text-xs text-danger">{state.error}</span>}
      {state?.message && <span className="text-xs text-success">{state.message}</span>}
    </ActionForm>
  );
}

/**
 * Rollenauswahl, speichert direkt beim Ändern.
 * Bewusst ohne <form action>: React setzt solche Formulare nach dem Absenden zurück,
 * dann sprang die Auswahl auf die alte Rolle, obwohl die neue gespeichert war.
 */
export function RoleSelect({ userId, role }: { userId: string; role: string }) {
  const tr = useT();
  const [value, setValue] = useState(role);
  const [saved, setSaved] = useState(role);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  // Kommt vom Server eine andere Rolle (z. B. nach Neuladen), diese übernehmen
  if (role !== saved) {
    setSaved(role);
    setValue(role);
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Select
        name="role"
        value={value}
        disabled={pending}
        aria-label={tr("Rolle")}
        aria-busy={pending}
        className="h-8 w-36 text-xs!"
        onChange={(e) => {
          const next = e.target.value;
          const before = value;
          setValue(next);
          setFailed(false);
          const fd = new FormData();
          fd.set("role", next);
          start(async () => {
            try {
              await setRole(userId, fd);
            } catch {
              setValue(before);
              setFailed(true);
            }
          });
        }}
      >
        <option value="user">{tr("Nutzer")}</option>
        <option value="admin">{tr("Administrator")}</option>
        <option value="guest">{tr("Gast")}</option>
      </Select>
      {failed && <span className="text-xs text-danger">{tr("Nicht gespeichert.")}</span>}
    </span>
  );
}
