"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { ErrorText, Field, Input } from "@/components/ui";
import { saveWeatherCity } from "./actions";

export function WeatherForm({ city }: { city: string }) {
  const tr = useT();
  const [state, action] = useActionState(saveWeatherCity, undefined);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Field label={tr("Ort")} hint={tr("Für den Wetter-Ausblick auf der Übersicht. Leer lassen, um ihn auszublenden.")}>
        <Input name="city" defaultValue={city} maxLength={100} placeholder={tr("z. B. Kiel")} />
      </Field>
      <ErrorText>{state?.error}</ErrorText>
      <div className="flex items-center gap-3">
        <SubmitButton>{tr("Speichern")}</SubmitButton>
        {state?.message && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </ActionForm>
  );
}
