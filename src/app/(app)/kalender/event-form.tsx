"use client";

import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState, useState } from "react";
import { buttonClass, Card, ErrorText, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { REMINDER_UNITS, reminderOptions, splitReminder } from "@/lib/reminders";
import { RECURRENCES, recurrenceLabel } from "@/lib/recurrence";
import { CATEGORIES } from "@/lib/categories";
import { QuickContactDialog } from "@/components/quick-contact";
import { AttachmentUploadDialog } from "@/components/attachment-upload";
import { LockedAttachments } from "@/components/locked-attachments";
import { RoomPicker, type RoomOption } from "@/components/room-picker";
import type { FormState } from "@/app/(auth)/actions";
import { LinkPicker, type LinkOption } from "@/components/link-picker";
import { DateInput, TimeSelect } from "@/components/date-time";
import { addDays, addMinutes, differenceInCalendarDays, differenceInMinutes, format } from "date-fns";

const at = (date: string, time: string) => new Date(`${date}T${time || "00:00"}`);
const valid = (d: Date) => !isNaN(d.getTime());

export type EventLinks = {
  contacts: { options: LinkOption[]; selected: LinkOption[] } | null;
  documents: { options: LinkOption[]; selected: LinkOption[]; locked?: { owner: string; count: number }[] } | null;
  /** Darf Kontakte anlegen (Knopf „Neu anlegen“ im Popup) */
  canCreateContact?: boolean;
  /** Darf Dateien hochladen (Knopf „Datei hochladen“) */
  canUploadDocument?: boolean;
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
  category: string;
  meetingUrl: string;
  needsMinutes: boolean;
  roomId: string;
};

export function EventForm({
  action,
  values,
  cancelHref,
  readOnly = false,
  links,
  backTo,
  rooms = [],
  eventId,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  values: EventValues;
  cancelHref: string;
  readOnly?: boolean;
  links?: EventLinks;
  /** Rücksprung nach dem Speichern, z. B. "/" für die Übersicht */
  backTo?: string;
  rooms?: RoomOption[];
  eventId?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [allDay, setAllDay] = useState(values.allDay);
  const [startDate, setStartDate] = useState(values.startDate);
  const [endDate, setEndDate] = useState(values.endDate);
  const [startTime, setStartTime] = useState(values.startTime);
  const [endTime, setEndTime] = useState(values.endTime);
  const [recurrence, setRecurrence] = useState(values.recurrence);

  /** Beginn ändern: Das Ende wandert mit, die Dauer bleibt (auch über Mitternacht). */
  function moveStart(date: string, time: string) {
    const oldStart = at(startDate, allDay ? "00:00" : startTime);
    const oldEnd = at(endDate, allDay ? "00:00" : endTime);
    const newStart = at(date, allDay ? "00:00" : time);
    setStartDate(date);
    setStartTime(time);
    if (!valid(newStart) || !valid(oldStart)) return;
    if (allDay) {
      const days = valid(oldEnd) ? Math.max(0, differenceInCalendarDays(oldEnd, oldStart)) : 0;
      setEndDate(format(addDays(newStart, days), "yyyy-MM-dd"));
      return;
    }
    const minutes = valid(oldEnd) ? differenceInMinutes(oldEnd, oldStart) : 60;
    const newEnd = addMinutes(newStart, minutes >= 0 ? minutes : 60);
    setEndDate(format(newEnd, "yyyy-MM-dd"));
    setEndTime(format(newEnd, "HH:mm"));
  }

  /** Endzeit vor dem Beginn am selben Tag: gemeint ist der nächste Tag (z. B. 23:00 bis 00:30). */
  function changeEndTime(time: string) {
    setEndTime(time);
    if (endDate === startDate && time <= startTime && valid(at(startDate, startTime)))
      setEndDate(format(addDays(at(startDate, "00:00"), 1), "yyyy-MM-dd"));
  }

  return (
    <Card className="p-5">
      <ActionForm action={formAction} className="grid gap-4 sm:grid-cols-2">
        {backTo && <input type="hidden" name="zurueck" value={backTo} />}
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
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Field label="Beginn">
              <DateInput
                name="startDate"
                value={startDate}
                onChange={(e) => moveStart(e.target.value, startTime)}
                required
              />
            </Field>
            {!allDay && (
              <Field label="Uhrzeit">
                <TimeSelect name="startTime" label="Beginn" value={startTime} onChange={(t) => moveStart(startDate, t)} />
              </Field>
            )}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Field label="Ende">
              <DateInput name="endDate" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </Field>
            {!allDay && (
              <Field label="Uhrzeit">
                <TimeSelect name="endTime" label="Ende" value={endTime} onChange={changeEndTime} />
              </Field>
            )}
          </div>
          <Field label="Ort">
            <Input name="location" defaultValue={values.location} maxLength={200} />
          </Field>
          <Field label="Erinnerung" hint="Kommt als Push-Nachricht, wenn sie in den Einstellungen aktiviert ist.">
            <ReminderInput initial={values.reminder} />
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
            <Field
              label="Serie endet am"
              hint={`${recurrenceLabel(recurrence, at(startDate, startTime)) ?? ""}. ` + (
                recurrence === "jaehrlich"
                  ? "Leer lassen für eine Serie ohne Ende."
                  : "Leer lassen: Die Serie endet nach einem Jahr.")
              }
            >
              <DateInput name="recurrenceUntil" defaultValue={values.recurrenceUntil} />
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
          <Field label="Kategorie" hint="Farbe im Kalender, z. B. online blau, vor Ort rot.">
            <Select name="category" defaultValue={values.category}>
              <option value="">Keine</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          {rooms.length > 0 ? (
            <Field label="Raum" hint="Belegte Räume werden markiert, freie vorgeschlagen.">
              <RoomPicker
                rooms={rooms}
                value={values.roomId}
                start={at(startDate, allDay ? "00:00" : startTime)}
                end={at(endDate, allDay ? "23:59" : endTime)}
                eventId={eventId}
                disabled={readOnly}
              />
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
          <Field
            label="Online-Meeting (Teams, Zoom …)"
            hint="Link zur Besprechung, erscheint als Knopf „Beitreten“."
            className="sm:col-span-2"
          >
            <Input
              name="meetingUrl"
              type="url"
              defaultValue={values.meetingUrl}
              placeholder="https://teams.microsoft.com/l/meetup-join/…"
              maxLength={1000}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              name="needsMinutes"
              defaultChecked={values.needsMinutes}
              className="size-4 accent-[var(--accent)]"
            />
            Meeting: Protokoll nötig
            <span className="text-xs text-muted">(erscheint danach in der Protokoll-Liste)</span>
          </label>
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
                CreateDialog={links.canCreateContact ? QuickContactDialog : undefined}
                createLabel="Als neuen Kontakt anlegen"
                createHint="Kontakt fehlt? Neu anlegen"
              />
            </LinkField>
          )}
          {links?.documents && (
            <LinkField
              label="Dokumente"
              hint={
                readOnly
                  ? undefined
                  : "Unterlagen zum Termin. Alle, mit denen der Termin geteilt ist, dürfen deine angehängten Dateien lesen."
              }
            >
              <LinkPicker
                name="documentIds"
                hrefBase="/dokumente"
                placeholder="Dokument suchen und hinzufügen …"
                options={links.documents.options}
                selected={links.documents.selected}
                readOnly={readOnly}
                empty="Keine Dokumente verknüpft"
                CreateDialog={links.canUploadDocument ? AttachmentUploadDialog : undefined}
                createLabel="Neue Datei hochladen"
                createHint="Datei hochladen und anhängen"
              />
              <LockedAttachments locked={links.documents.locked} />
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

/** Erinnerung: Vorauswahl oder eigene Zeit (Zahl + Einheit). Gesendet wird die Minutenzahl. */
function ReminderInput({ initial }: { initial: string }) {
  const isPreset = reminderOptions.some((o) => o.value === initial);
  const [choice, setChoice] = useState(isPreset ? initial : "eigene");
  const start = !isPreset && initial ? splitReminder(Number(initial)) : { amount: 3, unit: 1440 };
  const [amount, setAmount] = useState(String(start.amount));
  const [unit, setUnit] = useState(start.unit);
  const minutes = choice === "eigene" ? (amount === "" ? "" : String(Math.round(Number(amount) * unit))) : choice;
  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="reminder" value={minutes} />
      <Select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Erinnerung">
        {reminderOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value="eigene">Eigene Zeit …</option>
      </Select>
      {choice === "eigene" && (
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            max={999}
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-24"
            aria-label="Anzahl"
          />
          <Select value={unit} onChange={(e) => setUnit(Number(e.target.value))} aria-label="Einheit" className="w-32">
            {REMINDER_UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </Select>
          <span className="text-sm text-muted">vorher</span>
        </div>
      )}
    </div>
  );
}
