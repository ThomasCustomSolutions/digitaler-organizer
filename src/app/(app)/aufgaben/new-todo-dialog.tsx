"use client";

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
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const quickRef = useRef<HTMLFormElement>(null);

  return (
    <>
      <form
        ref={quickRef}
        action={async (fd) => {
          await quickAddTodo(listId, fd);
          setTitle("");
        }}
        className="mb-5 flex gap-2"
      >
        <Input
          name="title"
          placeholder="Neue Aufgabe hinzufügen …"
          required
          maxLength={200}
          autoComplete="off"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button aria-label="Aufgabe hinzufügen" className="shrink-0">
          <Plus className="size-4" />
          <span className="hidden sm:inline">Hinzufügen</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={() => setOpen(true)}
          aria-label="Aufgabe mit Details anlegen"
        >
          <SlidersHorizontal className="size-4" />
          <span className="hidden sm:inline">Mit Details</span>
        </Button>
      </form>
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
    <Modal label="Neue Aufgabe" onClose={onClose} className="max-w-lg">
      <h2 className="mb-1 font-semibold">Neue Aufgabe</h2>
      <p className="mb-4 text-xs text-muted">
        Felder mit <span className="text-danger">*</span> sind Pflicht.
      </p>
      <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <Label required>Titel</Label>
          <Input
            name="title"
            defaultValue={initialTitle}
            required
            maxLength={200}
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label required>Fällig am</Label>
          <DateInput name="dueDate" defaultValue={today} required />
        </label>
        <label className="flex flex-col gap-1.5">
          <Label required>Priorität</Label>
          <Select name="priority" defaultValue="MITTEL" required>
            {Object.entries(priorityLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>Status</Label>
          <Select name="status" defaultValue="OFFEN">
            {Object.entries(statusLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <Label>Zuständig</Label>
          <Select name="assigneeId" defaultValue="">
            <option value="">Niemand</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>Notizen</Label>
          <Textarea name="notes" maxLength={5000} />
        </label>
        <div className="sm:col-span-2">
          <ErrorText>{state?.error}</ErrorText>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <SubmitButton pendingText="Anlegen …">Anlegen</SubmitButton>
        </div>
      </ActionForm>
    </Modal>
  );
}
