"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge, Button, Field, Input, Select } from "@/components/ui";
import { createApiKey, revokeApiKey } from "./actions";

export type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  canWrite: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  /** Ablaufdatum überschritten (vom Server berechnet) */
  expired: boolean;
  createdAt: string;
};

/** Persönliche API-Schlüssel: anlegen (einmal anzeigen), Liste, widerrufen. */
export function ApiKeys({ keys, canWrite }: { keys: ApiKeyRow[]; canWrite: boolean }) {
  const tr = useT();
  const [state, action] = useActionState(createApiKey, undefined);
  const [copied, setCopied] = useState(false);
  const date = (iso: string) => tr.fmt(new Date(iso), "d. MMM yyyy");

  return (
    <div className="flex flex-col gap-4">
      <ActionForm action={action} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <Field label={tr("Name")}>
          <Input name="name" required maxLength={60} placeholder={tr("z. B. Excel-Makro")} />
        </Field>
        <Field label={tr("Gültig")}>
          <Select name="days" defaultValue="90">
            <option value="30">{tr("30 Tage")}</option>
            <option value="90">{tr("90 Tage")}</option>
            <option value="365">{tr("1 Jahr")}</option>
            <option value="0">{tr("Unbegrenzt")}</option>
          </Select>
        </Field>
        <SubmitButton>
          <KeyRound className="size-4" /> {tr("Schlüssel erzeugen")}
        </SubmitButton>
        <label className={canWrite ? "flex cursor-pointer items-center gap-2 text-sm sm:col-span-3" : "flex items-center gap-2 text-sm opacity-60 sm:col-span-3"}>
          <input type="checkbox" name="canWrite" disabled={!canWrite} className="size-4 accent-[var(--accent)]" />
          {tr("Darf auch schreiben und importieren (sonst nur lesen und exportieren)")}
        </label>
        {state?.error && <p className="text-sm text-danger sm:col-span-3">{state.error}</p>}
      </ActionForm>

      {state?.key && (
        <div className="flex flex-col gap-2 rounded-lg border border-accent bg-surface-2 p-3">
          <p className="text-sm font-medium">{tr("Dein neuer Schlüssel. Er wird nur jetzt angezeigt, bitte sicher aufbewahren:")}</p>
          <div className="flex gap-2">
            <Input readOnly value={state.key} aria-label={tr("API-Schlüssel")} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
            <Button
              type="button"
              variant="secondary"
              aria-label={tr("Schlüssel kopieren")}
              onClick={async () => {
                await navigator.clipboard.writeText(state.key!);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </Button>
          </div>
        </div>
      )}

      {keys.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {keys.map((k) => {
            const expired = k.expired;
            const inactive = !!k.revokedAt || expired;
            return (
              <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className={inactive ? "font-medium text-muted line-through" : "font-medium"}>{k.name}</span>
                <code className="text-xs text-muted">{k.prefix}…</code>
                <Badge tone={k.canWrite ? "accent" : "neutral"}>{k.canWrite ? tr("Lesen und schreiben") : tr("Nur lesen")}</Badge>
                {k.revokedAt ? (
                  <Badge tone="danger">{tr("Widerrufen")}</Badge>
                ) : expired ? (
                  <Badge tone="warning">{tr("Abgelaufen")}</Badge>
                ) : null}
                <span className="flex-1 basis-full text-xs text-muted sm:basis-auto">
                  {tr("Angelegt {date}", { date: date(k.createdAt) })}
                  {" · "}
                  {k.expiresAt ? tr("gültig bis {date}", { date: date(k.expiresAt) }) : tr("unbegrenzt gültig")}
                  {" · "}
                  {k.lastUsedAt ? tr("zuletzt benutzt {when}", { when: tr.fromNow(new Date(k.lastUsedAt)) }) : tr("noch nie benutzt")}
                </span>
                {!inactive && (
                  <form action={revokeApiKey.bind(null, k.id)}>
                    <ConfirmButton confirm={tr("Schlüssel „{name}“ widerrufen? Programme, die ihn nutzen, verlieren sofort den Zugriff.", { name: k.name })} variant="ghost" size="sm">
                      <Trash2 className="size-4" /> {tr("Widerrufen|Knopf")}
                    </ConfirmButton>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
