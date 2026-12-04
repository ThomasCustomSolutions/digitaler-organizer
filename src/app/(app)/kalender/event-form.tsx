"use client";

import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState, useState } from "react";
import { buttonClass, Card, ErrorText, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { reminderOptions } from "@/lib/reminders";
import { RECURRENCES } from "@/lib/recurrence";
import type { FormState } from "@/app/(auth)/actions";
import { LinkPicker, type LinkOption } from "@/components/link-picker";

export type EventLinks = {
  contacts: { options: LinkOption[]; selected: LinkOption[] } | null;
  documents: { options: LinkOption[]; selected: LinkOption[] } | null;
};

export type EventValues = {
  title: string;
  description: string;
  location: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  reminder: string;
  isPublic: boolean;
  recurrence: string;
  recurrenceUntil: string;
};

export function EventForm({
  action,
  values,
  cancelHref,
  readOnly = false,
  links,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  values: EventValues;
  cancelHref: string;
  readOnly?: boolean;
  links?: EventLinks;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [allDay, setAllDay] = useState(values.allDay);
  const [startDate, setStartDate] = useState(values.startDate);
  const [endDate, setEndDate] = useState(values.endDate);
  const [recurrence, setRecurrence] = useState(values.recurrence);

  return (
    <Card className="p-5">
      <ActionForm action={formAction} className="grid gap-4 sm:grid-cols-2">
        <fieldset disabled={readOnly} className="contents">
          <Field label="Titel" className="sm:col-span-2">
            <Input name="title" defaultValue={values.title} required maxLength={200} autoFocus={!values.title} />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              name="allDay"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="size-4 accent-[var(--accent)]"
            />
            Ganztägig
          </label>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Beginn">
              <Input
                name="startDate"
                type="date"
                value={startDate}
                onChange={(e) => {
                  // Ende mitziehen, wenn es sonst vor dem Beginn läge
                  if (e.target.value > endDate) setEndDate(e.target.value);
                  setStartDate(e.target.value);
                }}
                required
              />
            </Field>
            {!allDay && (
              <Field label="Uhrzeit">
                <Input name="startTime" type="time" defaultValue={values.startTime} required className="w-28" />
              </Field>
            )}
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Ende">
              <Input
                name="endDate"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </Field>
            {!allDay && (
              <Field label="Uhrzeit">
                <Input name="endTime" type="time" defaultValue={values.endTime} required className="w-28" />
              </Field>
            )}
          </div>
          <Field label="Ort">
            <Input name="location" defaultValue={values.location} maxLength={200} />
          </Field>
          <Field label="Erinnerung" hint="Kommt als Push-Nachricht, wenn sie in den Einstellungen aktiviert ist.">
            <Select name="reminder" defaultValue={values.reminder}>
              {reminderOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Wiederholung">
            <Select name="recurrence" value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
              {RECURRENCES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          {recurrence ? (
            <Field label="Serie endet am" hint="Leer lassen für eine Serie ohne Ende.">
              <Input name="recurrenceUntil" type="date" defaultValue={values.recurrenceUntil} min={startDate} />
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
          <Field
            label="Sichtbarkeit"
            hint="Öffentliche Termine sehen alle Nutzer und Gäste (nur lesen)."
            className="sm:col-span-2"
          >
            <Select name="visibility" defaultValue={values.isPublic ? "oeffentlich" : "privat"}>
              <option value="privat">Privat (nur ich und Personen, mit denen ich teile)</option>
              <option value="oeffentlich">Öffentlich</option>
            </Select>
          </Field>
          {links?.contacts && (
            <LinkField label="Kontakte" hint={readOnly ? undefined : "Teilnehmer oder Ansprechpartner zum Termin."}>
              <LinkPicker
                name="contactIds"
                hrefBase="/kontakte"
                placeholder="Kontakt suchen und hinzufügen …"
                options={links.contacts.options}
                selected={links.contacts.selected}
                readOnly={readOnly}
                empty="Keine Kontakte verknüpft"
              />
            </LinkField>
          )}
          {links?.documents && (
            <LinkField
              label="Dokumente"
              hint={readOnly ? undefined : "Unterlagen zum Termin, z. B. Einladung oder Rechnung."}
            >
              <LinkPicker
                name="documentIds"
                hrefBase="/dokumente"
                placeholder="Dokument suchen und hinzufügen …"
                options={links.documents.options}
                selected={links.documents.selected}
                readOnly={readOnly}
                empty="Keine Dokumente verknüpft"
              />
            </LinkField>
          )}
          <Field label="Beschreibung" className="sm:col-span-2">
            <Textarea name="description" defaultValue={values.description} maxLength={5000} />
          </Field>
        </fieldset>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          {!readOnly && <SubmitButton pendingText="Speichern …">Speichern</SubmitButton>}
          <Link href={cancelHref} className={buttonClass("ghost")}>
            {readOnly ? "Zurück" : "Abbrechen"}
          </Link>
        </div>
      </ActionForm>
    </Card>
  );
}

/** Wie Field, aber ohne <label>: Ein Label würde Klicks an die Entfernen-Knöpfe weiterreichen. */
function LinkField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5 sm:col-span-2">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}
