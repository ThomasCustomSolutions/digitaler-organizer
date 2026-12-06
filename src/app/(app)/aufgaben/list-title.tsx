"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { Check, Pencil, X } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { Button, ErrorText, Input } from "@/components/ui";
import { renameList } from "./actions";

/**
 * Überschrift der aktuellen Liste. Wer die Liste verwalten darf, kann sie über den
 * Stift umbenennen (Enter speichert, Escape bricht ab). Doppelte Namen meldet der Server.
 */
export function ListTitle({ listId, name, canRename }: { listId: string; name: string; canRename: boolean }) {
  const tr = useT();
  const [editing, setEditing] = useState(false);
  // Nach erfolgreichem Speichern zurück zur Überschrift
  const [state, action] = useActionState(async (prev: FormState, data: FormData) => {
    const res = await renameList(listId, prev, data);
    if (res?.message) setEditing(false);
    return res;
  }, undefined);

  if (!editing)
    return (
      <span className="flex min-w-0 items-center gap-1">
        <h2 className="truncate text-lg font-semibold">{name}</h2>
        {canRename && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="px-2 text-muted"
            title={tr("Liste umbenennen")}
            aria-label={tr("Liste umbenennen")}
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-4" />
          </Button>
        )}
      </span>
    );

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ActionForm
        action={action}
        className="flex items-center gap-1.5"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setEditing(false);
          }
        }}
      >
        <Input
          name="name"
          defaultValue={name}
          required
          maxLength={80}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          aria-label={tr("Name der Liste")}
          aria-invalid={!!state?.error}
          className="h-9 w-56 max-w-[60vw] text-base font-semibold"
        />
        <Button size="sm" className="px-2.5" title={tr("Speichern")} aria-label={tr("Speichern")}>
          <Check className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2.5"
          title={tr("Abbrechen")}
          aria-label={tr("Abbrechen")}
          onClick={() => setEditing(false)}
        >
          <X className="size-4" />
        </Button>
      </ActionForm>
      {state?.error && <ErrorText>{state.error}</ErrorText>}
    </div>
  );
}
