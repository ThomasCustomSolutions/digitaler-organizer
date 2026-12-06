"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState, useEffect, useRef, useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { Button, ErrorText, Input, Select, Textarea } from "@/components/ui";
import { DateInput } from "@/components/date-time";
import { SubmitButton } from "@/components/submit-button";
import { priorityLabel, statusLabel } from "@/lib/todo-labels";
import { createTodo, quickAddTodo } from "./actions";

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

/**
 * Schnelleingabe (nur Titel) plus „Mit Details“: öffnet ein Fenster, in dem
 * gleich Fälligkeit, Priorität, Zuständige und Notizen eingetragen werden.
 */
export function NewTodo({
  listId,
  people,
  today,
}: {
  listId: string;
  people: { id: string; name: string }[];
  today: string;
}) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [quickError, setQuickError] = useState<string>();
  const quickRef = useRef<HTMLFormElement>(null);
  // Knopf „Neue Aufgabe“ im Seitenkopf öffnet das Fenster mit Details
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("neue-aufgabe", show);
    return () => window.removeEventListener("neue-aufgabe", show);
  }, []);

  return (
    <>
      <form
        ref={quickRef}
        action={async (fd) => {
          const res = await quickAddTodo(listId, fd);
          setQuickError(res.error);
          if (!res.error) setTitle("");
        }}
        className={quickError ? "mb-2 flex gap-2" : "mb-5 flex gap-2"}
      >
        <Input
          name="title"
          placeholder={tr("Neue Aufgabe hinzufügen …")}
          required
          maxLength={200}
          autoComplete="off"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setQuickError(undefined);
          }}
          aria-invalid={!!quickError}
        />
        <Button aria-label={tr("Aufgabe hinzufügen")} className="shrink-0">
          <Plus className="size-4" />
          <span className="hidden sm:inline">{tr("Hinzufügen")}</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={() => setOpen(true)}
          aria-label={tr("Aufgabe mit Details anlegen")}
        >
          <SlidersHorizontal className="size-4" />
          <span className="hidden sm:inline">{tr("Mit Details")}</span>
        </Button>
      </form>
      {quickError && (
        <div className="mb-5">
          <ErrorText>{quickError}</ErrorText>
        </div>
      )}
      {open && (
        <DetailDialog
          listId={listId}
          people={people}
          today={today}
          initialTitle={title}
          onClose={() => setOpen(false)}
          onCreated={() => {
            setTitle("");
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function DetailDialog({
  listId,
  people,
  today,
  initialTitle,
  onClose,
  onCreated,
}: {
  listId: string;
  people: { id: string; name: string }[];
  today: string;
  initialTitle: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const tr = useT();
  const [state, action] = useActionState(
    createTodo.bind(null, listId),
    undefined,
  );
  const done = useRef(onCreated);
  useEffect(() => {
    done.current = onCreated;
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
            defaultValue={initialTitle}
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
        <label className="flex flex-col gap-1.5">
          <Label>{tr("Zuständig")}</Label>
          <Select name="assigneeId" defaultValue="">
            <option value="">{tr("Niemand")}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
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
