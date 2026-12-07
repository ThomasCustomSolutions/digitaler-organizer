"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState, useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { Button, ErrorText, Input, Select, Textarea } from "@/components/ui";
import { AssigneePicker } from "./assignee-picker";
import { DateInput } from "@/components/date-time";
import { SubmitButton } from "@/components/submit-button";
import { priorityLabel, statusLabel } from "@/lib/todo-labels";
import { createTodo } from "./actions";

/** Pflichtfeld-Beschriftung mit rotem Sternchen */
function Label({
  children,
  required,
}: {
  children: string;
  required?: boolean;
}) {
  return (
    <span className="text-sm font-medium">
      {children}
      {required && (
        <span className="ml-0.5 text-danger" aria-hidden>
          *
        </span>
      )}
    </span>
  );
}

type ListOption = { id: string; name: string; members: string[] };

/**
 * „Neue Aufgabe“: Der Knopf im Seitenkopf öffnet ein Fenster, in dem gleich Fälligkeit,
 * Priorität, Zuständige und Notizen eingetragen werden. In der Gesamtübersicht
 * („Alle Listen“) wird zusätzlich die Liste gewählt.
 */
export function NewTodo({
  lists,
  listId,
  people,
  today,
  canGrant,
  meId,
  autoOpen = false,
}: {
  /** Angemeldeter Nutzer: ist im Fenster schon als zuständig angehakt */
  meId: string;
  /** Direkt geöffnet (Schnellaktion „Aufgabe“ auf der Übersicht) */
  autoOpen?: boolean;
  /** Listen, in denen der Nutzer anlegen darf (mit Mitgliedern) */
  lists: ListOption[];
  /** Feste Liste (normale Listenansicht) oder null = im Fenster wählen */
  listId: string | null;
  people: { id: string; name: string }[];
  today: string;
  canGrant: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("neue-aufgabe", show);
    return () => window.removeEventListener("neue-aufgabe", show);
  }, []);
  if (!open) return null;
  return (
    <DetailDialog
      lists={lists}
      listId={listId}
      people={people}
      today={today}
      canGrant={canGrant}
      meId={meId}
      onClose={() => setOpen(false)}
    />
  );
}

function DetailDialog({
  lists,
  listId,
  people,
  today,
  canGrant,
  meId,
  onClose,
}: {
  meId: string;
  lists: ListOption[];
  listId: string | null;
  people: { id: string; name: string }[];
  today: string;
  canGrant: boolean;
  onClose: () => void;
}) {
  const tr = useT();
  const [state, action] = useActionState(
    createTodo.bind(null, listId),
    undefined,
  );
  const [chosen, setChosen] = useState(listId ?? lists[0]?.id ?? "");
  const members = lists.find((l) => l.id === chosen)?.members ?? [];
  const done = useRef(onClose);
  useEffect(() => {
    done.current = onClose;
  });
  useEffect(() => {
    if (state?.message) done.current();
  }, [state]);

  return (
    <Modal label={tr("Neue Aufgabe")} onClose={onClose} className="max-w-lg">
      <h2 className="mb-1 font-semibold">{tr("Neue Aufgabe")}</h2>
      <p className="mb-4 text-xs text-muted">
        {tr("Felder mit")}{" "}<span className="text-danger">*</span> {tr("sind Pflicht.")}</p>
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <Label required>{tr("Titel")}</Label>
          <Input
            name="title"
            autoFocus
            required
            maxLength={200}
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label required>{tr("Fällig am")}</Label>
          <DateInput name="dueDate" defaultValue={today} required />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label required>{tr("Priorität")}</Label>
          <Select name="priority" defaultValue="MITTEL" required>
            {Object.entries(priorityLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>{tr("Status")}</Label>
          <Select name="status" defaultValue="OFFEN">
            {Object.entries(statusLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v)}
              </option>
            ))}
          </Select>
        </label>
        {listId === null && (
          <label className="flex flex-col gap-1.5">
            <Label required>{tr("Liste")}</Label>
            <Select name="listId" value={chosen} onChange={(e) => setChosen(e.target.value)} required>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>{tr("Zuständig")}</Label>
          <AssigneePicker
            key={chosen}
            people={people}
            members={members}
            canGrant={canGrant}
            defaultSelected={people.some((p) => p.id === meId) ? [meId] : []}
          />
        </div>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>{tr("Notizen")}</Label>
          <Textarea name="notes" maxLength={5000} />
        </label>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr("Abbrechen")}</Button>
          <SubmitButton pendingText={tr("Anlegen …")}>{tr("Anlegen")}</SubmitButton>
        </div>
      </ActionForm>
    </Modal>
  );
}
