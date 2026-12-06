"use client";

import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState } from "react";
import { updateTodo } from "../actions";
import { buttonClass, Card, ErrorText, Field, Input, Select, Textarea } from "@/components/ui";
import { DateInput } from "@/components/date-time";
import { SubmitButton } from "@/components/submit-button";
import { priorityLabel, statusLabel } from "@/lib/todo-labels";
import { LinkPicker, type LinkOption } from "@/components/link-picker";
import { AssigneePicker } from "../assignee-picker";
import { AttachmentUploadDialog } from "@/components/attachment-upload";
import { LockedAttachments } from "@/components/locked-attachments";

type Props = {
  todo: {
    id: string;
    title: string;
    notes: string;
    status: string;
    priority: string;
    dueDate: string;
    assigneeIds: string[];
    listId: string;
  };
  lists: { id: string; name: string }[];
  people: { id: string; name: string }[];
  /** Wer die Liste schon sehen kann */
  members: string[];
  canGrant: boolean;
  backHref: string;
  /** Rücksprung-Adresse der Übersicht (Liste, Ansicht, Filter) */
  back: string | null;
  readOnly: boolean;
  documents: { options: LinkOption[]; selected: LinkOption[]; locked: { owner: string; count: number }[] } | null;
  canUploadDocument: boolean;
};

export function TodoForm({ todo, lists, people, members, canGrant, backHref, back, readOnly, documents, canUploadDocument }: Props) {
  const tr = useT();
  const [state, action] = useActionState(updateTodo.bind(null, todo.id), undefined);
  return (
    <Card className="p-5">
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
        <fieldset disabled={readOnly} className="contents">
          <Field label={tr("Titel")} className="sm:col-span-2">
            <Input name="title" defaultValue={todo.title} required maxLength={200} />
          </Field>
          <Field label={tr("Status")}>
            <Select name="status" defaultValue={todo.status}>
              {Object.entries(statusLabel).map(([k, v]) => (
                <option key={k} value={k}>{tr(v)}</option>
              ))}
            </Select>
          </Field>
          <Field label={tr("Priorität")}>
            <Select name="priority" defaultValue={todo.priority}>
              {Object.entries(priorityLabel).map(([k, v]) => (
                <option key={k} value={k}>{tr(v)}</option>
              ))}
            </Select>
          </Field>
          <Field label={tr("Fällig am")}>
            <DateInput name="dueDate" defaultValue={todo.dueDate} />
          </Field>
          <Field label={tr("Liste")}>
            <Select name="listId" defaultValue={todo.listId}>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium">{tr("Zuständig")}</span>
            <AssigneePicker
              people={people}
              members={members}
              defaultSelected={todo.assigneeIds}
              disabled={readOnly}
              canGrant={canGrant}
            />
          </div>
          <Field label={tr("Notizen")} className="sm:col-span-2">
            <Textarea name="notes" defaultValue={todo.notes} maxLength={5000} />
          </Field>
          {documents && (
            <div role="group" aria-label={tr("Dateien")} className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium">{tr("Dateien")}</span>
              {/* Merker: Anhänge wurden mitgeschickt (sonst bleiben sie unverändert) */}
              <input type="hidden" name="hasDocuments" value="1" />
              <LinkPicker
                name="documentIds"
                hrefBase="/dokumente"
                browse
                placeholder={tr("Dokument suchen und anhängen …")}
                options={documents.options}
                selected={documents.selected}
                readOnly={readOnly}
                empty={tr("Keine Dateien angehängt")}
                CreateDialog={canUploadDocument ? AttachmentUploadDialog : undefined}
                createLabel={tr("Neue Datei hochladen")}
                createHint={tr("Datei hochladen und anhängen")}
              />
              <LockedAttachments locked={documents.locked} />
              {!readOnly && (
                <span className="text-xs text-muted">{tr("Alle, mit denen die Liste geteilt ist, dürfen deine angehängten Dateien lesen.")}</span>
              )}
            </div>
          )}
        </fieldset>
        {back && <input type="hidden" name="zurueck" value={back} />}
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          {!readOnly && <SubmitButton pendingText={tr("Speichern …")}>{tr("Speichern")}</SubmitButton>}
          <Link href={backHref} className={buttonClass("ghost")}>
            {tr("Zurück")}</Link>
        </div>
      </ActionForm>
    </Card>
  );
}
