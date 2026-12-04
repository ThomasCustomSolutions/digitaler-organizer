"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { NEWS_TOPICS } from "@/lib/news";
import { saveNewsTopics } from "./actions";

export function NewsForm({ selected }: { selected: string[] }) {
  const [state, action] = useActionState(saveNewsTopics, undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {NEWS_TOPICS.map((t) => (
          <label key={t.key} className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="topic"
              value={t.key}
              defaultChecked={selected.includes(t.key)}
              className="size-4 accent-[var(--accent)]"
            />
            <span>
              {t.label} <span className="text-muted">· {t.source}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Speichern</SubmitButton>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}
