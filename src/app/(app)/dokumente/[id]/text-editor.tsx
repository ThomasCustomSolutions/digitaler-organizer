"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { ErrorText, Textarea, buttonClass } from "@/components/ui";
import { saveDocumentText } from "../actions";

/** Text-Dokument (z. B. Protokoll als Markdown) direkt in der App bearbeiten. */
export function TextEditor({ id, initial, doneHref }: { id: string; initial: string; doneHref: string }) {
  const tr = useT();
  const [state, action] = useActionState(saveDocumentText.bind(null, id), undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-3 p-4">
      <Textarea
        name="content"
        defaultValue={initial}
        aria-label={tr("Inhalt")}
        spellCheck
        className="min-h-[55vh] font-mono text-sm leading-relaxed"
        autoFocus
      />
      <ErrorText>{state?.error}</ErrorText>
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton pendingText={tr("Speichern …")}>{tr("Speichern")}</SubmitButton>
        <Link href={doneHref} className={buttonClass("ghost")}>
          {tr("Fertig")}
        </Link>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}
