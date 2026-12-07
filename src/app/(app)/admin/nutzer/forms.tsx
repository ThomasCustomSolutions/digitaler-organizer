"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Crown, KeyRound, Link2, RefreshCw, X } from "lucide-react";
import { createUser, newLoginLink, resetPassword, setRole, transferOwnership, type CreateUserState } from "./actions";
import { suggestUsername } from "@/lib/username";
import { generatePassword } from "@/lib/password";
import { Button, Card, ErrorText, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function CreateUserForm() {
  const tr = useT();
  const [open, setOpen] = useState(false);
  // Nach erfolgreichem Anlegen das Formular leeren, bei Fehlern die Eingaben behalten
  const [created, setCreated] = useState(0);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  // Benutzername folgt Vor- und Nachname, bis er von Hand geändert wird
  const [username, setUsername] = useState("");
  const [manual, setManual] = useState(false);
  const shownUsername = manual ? username : suggestUsername(first, last);
  const [state, action] = useActionState(async (prev: CreateUserState, data: FormData) => {
    const result = await createUser(prev, data);
    if (result?.message) {
      setCreated((n) => n + 1);
      setFirst("");
      setLast("");
      setUsername("");
      setManual(false);
    }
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
      {state?.message && (
        <div className="mb-4 rounded-lg bg-success-soft px-3 py-2.5 text-sm" role="status">
          <p className="text-success">{state.message}</p>
          {state.loginName && (
            <p className="mt-1">
              {tr("Anmeldename")}: <span className="font-mono font-medium">{state.loginName}</span>
            </p>
          )}
          {state.secret && (
            <CopyField
              label={state.secret.kind === "link" ? tr("Einmallink") : tr("Einmal-Passwort")}
              value={state.secret.value}
            />
          )}
        </div>
      )}
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2" key={created}>
        <Field label={tr("Vorname")}>
          <Input name="firstName" required autoComplete="off" maxLength={100} value={first} onChange={(e) => setFirst(e.target.value)} />
        </Field>
        <Field label={tr("Nachname")}>
          <Input name="lastName" autoComplete="off" maxLength={100} value={last} onChange={(e) => setLast(e.target.value)} />
        </Field>
        <Field
          label={tr("Benutzername")}
          hint={
            manual
              ? tr("Zum Anmelden, 3 bis 30 Zeichen: a-z, 0-9, Punkt, - und _.")
              : tr("Wird aus Vor- und Nachname gebildet (Umlaute ausgeschrieben). Ist er schon vergeben, kommt eine Zahl dazu. Änderbar.")
          }
        >
          <Input
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={30}
            value={shownUsername}
            onChange={(e) => {
              setManual(true);
              setUsername(e.target.value.toLowerCase());
            }}
          />
        </Field>
        <input type="hidden" name="usernameAuto" value={manual ? "" : "1"} />
        <Field
          label={tr("E-Mail")}
          hint={tr("Optional. Mit E-Mail kommt das Einmal-Passwort per Mail, ohne E-Mail bekommst du einen Einmallink zum Weitergeben.")}
        >
          <Input name="email" type="email" autoComplete="off" />
        </Field>
        <Field label={tr("Rolle")}>
          <Select name="role" defaultValue="user">
            <option value="user">{tr("Nutzer")}</option>
            <option value="admin">{tr("Administrator")}</option>
            <option value="guest">{tr("Gast (sieht nur öffentliche Termine)")}</option>
          </Select>
        </Field>
        <p className="self-end text-xs text-muted sm:pb-2">
          {tr("Das Passwort wird automatisch erzeugt. Beim ersten Login legt die Person ein eigenes fest.")}
        </p>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="sm:col-span-2">
          <SubmitButton pendingText={tr("Wird angelegt …")}>{tr("Anlegen")}</SubmitButton>
        </div>
      </ActionForm>
    </Card>
  );
}

/** Zeigt ein Geheimnis (Einmal-Passwort, Einmallink) mit Kopieren-Knopf. */
function CopyField({ label, value }: { label: string; value: string }) {
  const tr = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex w-full flex-wrap items-center gap-2">
      <span className="text-muted">{label}:</span>
      <Input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className="h-8 min-w-0 flex-1 basis-56 font-mono text-xs"
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {}
        }}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? tr("Kopiert") : tr("Kopieren")}
      </Button>
    </div>
  );
}

/** Konten ohne E-Mail: neuen Einmallink erzeugen und anzeigen (z. B. wenn der erste abgelaufen ist). */
export function LoginLinkButton({ userId, label = false }: { userId: string; label?: boolean }) {
  const tr = useT();
  const [result, setResult] = useState<{ link?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  if (result?.link)
    return (
      <div className="flex w-full flex-wrap items-center gap-2 text-sm">
        <CopyField label={tr("Einmallink")} value={result.link} />
        <Button type="button" variant="ghost" size="sm" onClick={() => setResult(null)}>
          {tr("Schließen")}
        </Button>
      </div>
    );
  return (
    <>
      <Button
        type="button"
        variant={label ? "secondary" : "ghost"}
        size="sm"
        disabled={pending}
        title={tr("Einmallink erzeugen")}
        aria-label={tr("Einmallink erzeugen")}
        onClick={() => start(async () => setResult(await newLoginLink(userId)))}
      >
        <Link2 className="size-4" />
        {label && tr("Einmallink")}
      </Button>
      {result?.error && <span className="text-xs text-danger">{result.error}</span>}
    </>
  );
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

/** Nur für den Eigentümer: Rolle an ein anderes Konto übergeben, mit Passwort bestätigt. */
export function TransferOwnerForm({ candidates }: { candidates: { id: string; name: string; admin: boolean }[] }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(transferOwnership, undefined);
  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)} disabled={!candidates.length}>
        <Crown className="size-4" /> {tr("Eigentümer-Rolle übergeben")}
      </Button>
    );
  return (
    <ActionForm action={action} className="flex w-full flex-col gap-3 sm:max-w-md">
      <Field label={tr("Neuer Eigentümer")}>
        <Select name="userId" required defaultValue="">
          <option value="" disabled>
            {tr("Konto wählen …")}
          </option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.admin ? "" : ` (${tr("wird Admin")})`}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={tr("Dein Passwort zur Bestätigung")}>
        <Input name="password" type="password" required autoComplete="current-password" />
      </Field>
      <p className="text-xs text-muted">
        {tr("Danach bist du ein normaler Admin. Das neue Konto ist geschützt, und nur es kann die Rolle wieder übergeben.")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton>{tr("Übergeben")}</SubmitButton>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {tr("Abbrechen")}
        </Button>
      </div>
      <ErrorText>{state?.error}</ErrorText>
    </ActionForm>
  );
}
