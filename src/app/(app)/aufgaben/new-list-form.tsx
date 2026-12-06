"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { ActionForm } from "@/components/action-form";
import { Button, ErrorText, Input } from "@/components/ui";
import { createList } from "./actions";

/** Neue Liste anlegen. Zeigt einen Hinweis, wenn es schon eine eigene Liste mit dem Namen gibt. */
export function NewListForm() {
  const tr = useT();
  const [state, action] = useActionState(createList, undefined);
  return (
    <div>
      <ActionForm action={action} className="flex gap-2">
        <Input name="name" placeholder={tr("Neue Liste")} required maxLength={80} aria-invalid={!!state?.error} />
        <Button variant="secondary" aria-label={tr("Liste anlegen")} className="px-3">
          <Plus className="size-4" />
        </Button>
      </ActionForm>
      {state?.error && (
        <div className="mt-1.5">
          <ErrorText>{state.error}</ErrorText>
        </div>
      )}
    </div>
  );
}
