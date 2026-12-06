"use client";

import { useT } from "@/components/i18n-provider";
import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/modal";
import { Button, ErrorText, Field, Input } from "@/components/ui";
import type { LinkOption } from "@/components/link-picker";
import { createContactQuick } from "@/app/(app)/kontakte/actions";

const FIELDS = [
  { key: "firstName", label: "Vorname *", required: true },
  { key: "lastName", label: "Nachname *", required: true },
  { key: "company", label: "Firma" },
  { key: "email", label: "E-Mail", type: "email" },
  { key: "phone", label: "Telefon", type: "tel" },
  { key: "postalCode", label: "PLZ" },
  { key: "city", label: "Ort" },
] as const;

/**
 * Popup „Neuer Kontakt“ für den Termin-Dialog. Legt den Kontakt sofort an und verknüpft ihn.
 * Hängt per Portal an <body>, damit seine Felder nicht im Termin-Formular landen.
 */
export function QuickContactDialog({
  query,
  onCreated,
  onClose,
}: {
  query: string;
  onCreated: (o: LinkOption) => void;
  onClose: () => void;
}) {
  const tr = useT();
  // Suchtext als Namen vorschlagen: „Erika Muster“ → Vorname Erika, Nachname Muster
  const [values, setValues] = useState<Record<string, string>>(() => {
    const [first = "", ...rest] = query.trim().split(/\s+/);
    return query && !/\d|@/.test(query) ? { firstName: first, lastName: rest.join(" ") } : ({} as Record<string, string>);
  });
  const [error, setError] = useState<string>();
  const [existing, setExisting] = useState<LinkOption>();
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const res = await createContactQuick(values);
      if ("error" in res) {
        setExisting(res.existing);
        return setError(res.error);
      }
      onCreated(res.option);
    });
  }

  return createPortal(
    <Modal label={tr("Neuen Kontakt anlegen")} onClose={onClose} className="max-w-lg">
      <h2 className="mb-4 text-lg font-semibold">{tr("Neuen Kontakt anlegen")}</h2>
      <div
        className="grid gap-3 sm:grid-cols-2"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          }
        }}
      >
        {FIELDS.map((f) => (
          <Field key={f.key} label={tr(f.label)}>
            <Input
              type={"type" in f ? f.type : "text"}
              value={values[f.key] ?? ""}
              required={"required" in f}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              maxLength={150}
            />
          </Field>
        ))}
      </div>
      <p className="mt-2 mb-2 text-xs text-muted">{tr("* Pflichtfelder. Weitere Angaben später unter Kontakte.")}</p>
      <ErrorText>{error}</ErrorText>
      {existing && (
        <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => onCreated(existing)}>
          {tr("Vorhandenen Kontakt verknüpfen")}
        </Button>
      )}
      <div className="mt-4 flex gap-2">
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? tr("Speichern …") : tr("Anlegen und verknüpfen")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr("Abbrechen")}</Button>
      </div>
    </Modal>,
    document.body,
  );
}
